// Pymble Pride Outreach Tracker API: a Cloudflare Worker with a D1 database.
// Secrets (set in Cloudflare): IMPACT_CODE, MENTOR_CODE, LOCATIONIQ_KEY (optional),
// LOCATIONIQ_MAP_KEY (optional, a second key for map tiles shown in the browser).

const ROLES = { impact: 1, mentor: 2 };
const MAX_FILE = 1400000; // D1 rows hold up to about 2 MB; base64 adds a third
const FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const KINDS = ['Letter', 'Photo', 'Press', 'Document'];
const PROGRAMS = ['FRC', 'FTC', 'FLL', 'FGC', 'Other'];
const STATUSES = ['pending', 'approved', 'rejected'];

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => { throw new HttpError(s, m); };
const now = () => Math.floor(Date.now() / 1000);
const q = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

async function sha(t) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function safeEq(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
function rand() { const a = new Uint8Array(32); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function toB64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

// ---------- validation ----------
const str = (v, min, max, label) => { v = String(v ?? '').trim(); if (v.length < min || v.length > max) bad(`${label} must be ${min} to ${max} characters`); return v; };
const num = (v, min, max, label) => { v = Number(v); if (!Number.isFinite(v) || v < min || v > max) bad(`${label} must be between ${min} and ${max}`); return v; };
const ids = (a) => Array.isArray(a) ? [...new Set(a.map(Number).filter(Number.isInteger))] : [];
const dateStr = (v) => { v = String(v || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) bad('Date must look like 2026-12-14'); return v; };
const program = (v) => { if (!PROGRAMS.includes(v)) bad('Program must be FRC, FTC, FLL, FGC or Other'); return v; };
async function body(request) { try { return await request.json(); } catch { return bad('Send JSON'); } }
async function mustExist(env, table, list) {
  if (!list.length) return;
  const r = await q(env, `SELECT COUNT(*) n FROM ${table} WHERE id IN (${list.map(() => '?').join(',')})`, ...list).first();
  if (r.n !== list.length) bad('One of the selected teams does not exist');
}
async function typeId(env, name) {
  const r = await q(env, 'SELECT id FROM activity_types WHERE name = ?', String(name || '')).first();
  return r ? r.id : bad('Choose a valid activity type');
}

// ---------- sign-in and limits ----------
async function who(env, request) {
  const h = request.headers.get('Authorization') || '';
  if (!h.startsWith('Bearer ')) return null;
  const r = await q(env, 'SELECT role FROM auth_sessions WHERE token_hash = ? AND expires_at > ?', await sha(h.slice(7)), now()).first();
  return r ? r.role : null;
}
function need(role, min) {
  if (!role) bad('Please sign in', 401);
  if (ROLES[role] < ROLES[min]) bad('Only a mentor can do that', 403);
}
async function ipKey(request) { return sha((request.headers.get('CF-Connecting-IP') || 'unknown') + '|outreach'); }
async function tooMany(env, ip, kind, max, windowSec) {
  const r = await q(env, 'SELECT COUNT(*) n FROM login_attempts WHERE ip_hash = ? AND kind = ? AND at > ?', ip, kind, now() - windowSec).first();
  return r.n >= max;
}
const note = (env, ip, kind) => q(env, 'INSERT INTO login_attempts(ip_hash, kind, at) VALUES (?,?,?)', ip, kind, now()).run();

async function login(request, env) {
  const ip = await ipKey(request);
  if (await tooMany(env, ip, 'login', 5, 600)) bad('Too many wrong codes. Try again in 10 minutes.', 429);
  const b = await body(request);
  const role = b.role === 'mentor' ? 'mentor' : 'impact';
  const code = String(b.code || '');
  const isMentor = !!env.MENTOR_CODE && await safeEq(code, env.MENTOR_CODE);
  const isImpact = !!env.IMPACT_CODE && await safeEq(code, env.IMPACT_CODE);
  if (!(role === 'mentor' ? isMentor : (isImpact || isMentor))) { await note(env, ip, 'login'); bad('That code is not right', 401); }
  const token = rand(), exp = now() + 12 * 3600;
  await q(env, 'INSERT INTO auth_sessions(token_hash, role, expires_at) VALUES (?,?,?)', await sha(token), role, exp).run();
  await q(env, 'DELETE FROM auth_sessions WHERE expires_at < ?', now()).run();
  await q(env, 'DELETE FROM login_attempts WHERE at < ?', now() - 86400).run();
  return json({ token, role, expires_at: exp });
}

async function ownEntry(env, id, key) {
  if (!id || !key) return null;
  const e = await q(env, 'SELECT id, edit_key_hash FROM hour_entries WHERE id = ?', id).first();
  return e && e.edit_key_hash && e.edit_key_hash === await sha(String(key)) ? e : null;
}
async function entryView(env, id) {
  const e = await q(env, `SELECT e.id, e.activity_id, a.name AS activity_name, a.activity_date, e.minutes, e.note, e.status
    FROM hour_entries e JOIN activities a ON a.id = e.activity_id WHERE e.id = ?`, id).first();
  e.team_ids = (await q(env, 'SELECT team_id FROM hour_entry_teams WHERE entry_id = ?', id).all()).results.map((r) => r.team_id);
  return e;
}

// calendar events, workshop tasks and 3D print jobs share one small CRUD helper
const SIMPLE = {
  calendar: { table: 'calendar_events', fields: { title: ['s', 1, 120], event_date: ['d'], place: ['s', 0, 200], notes: ['s', 0, 300] } },
  tasks: { table: 'tasks', fields: { title: ['s', 1, 120], owner_name: ['s', 0, 80], due_date: ['o'], status: ['e', ['To do', 'Doing', 'Done']] } },
  prints: { table: 'print_jobs', fields: { part: ['s', 1, 120], material: ['s', 0, 60], grams: ['n', 0, 100000], status: ['e', ['Queued', 'Printing', 'Done']] } },
};
function cleanSimple(fields, b, partial) {
  const o = {};
  for (const [k, [t, a, c]] of Object.entries(fields)) {
    let v = b[k];
    if (partial && v === undefined) continue;
    if (t === 's') o[k] = str(v, a, c, k);
    else if (t === 'd') o[k] = dateStr(v);
    else if (t === 'o') o[k] = v ? dateStr(v) : null;
    else if (t === 'n') o[k] = num(v ?? 0, a, c, k);
    else if (t === 'e') { if (v === undefined) v = a[0]; if (!a.includes(v)) bad(`${k} must be one of: ${a.join(', ')}`); o[k] = v; }
  }
  return o;
}

// ---------- maps ----------
async function geocode(env, text) {
  if (!env.LOCATIONIQ_KEY || !text) return null;
  try {
    const u = `https://${env.LOCATIONIQ_REGION || 'us1'}.locationiq.com/v1/search?key=${encodeURIComponent(env.LOCATIONIQ_KEY)}&q=${encodeURIComponent(text)}&format=json&limit=1`;
    const r = await fetch(u);
    if (!r.ok) return null;
    const a = await r.json();
    return a && a[0] ? { lat: Number(a[0].lat), lng: Number(a[0].lon) } : null;
  } catch { return null; }
}

// ---------- data ----------
async function allData(env) {
  const all = async (sql) => (await env.DB.prepare(sql).all()).results;
  const [teams, students, acts, at, ah, entries, et, helped, ev, calendar, tasks, prints] = await Promise.all([
    all('SELECT id, program, number, name FROM teams WHERE active = 1 ORDER BY program, number'),
    all('SELECT id, name FROM students WHERE active = 1 ORDER BY name'),
    all(`SELECT a.id, a.name, t.name AS type, a.activity_date AS date, a.people_reached, a.other_teams_helped,
                a.location_text, a.status, a.mentor_comment AS comment
         FROM activities a JOIN activity_types t ON t.id = a.type_id ORDER BY a.activity_date DESC, a.id DESC`),
    all('SELECT activity_id, team_id FROM activity_teams'),
    all('SELECT activity_id, helped_team_id FROM activity_helped_teams'),
    all(`SELECT e.id, e.activity_id, e.student_id, s.name AS student_name, e.submitted_name, e.minutes, e.note, e.status, e.submitted_at
         FROM hour_entries e LEFT JOIN students s ON s.id = e.student_id ORDER BY e.id`),
    all('SELECT entry_id, team_id FROM hour_entry_teams'),
    all('SELECT id, program, number, name, location_text, lat, lng, contact_email, notes FROM helped_teams ORDER BY program, number'),
    all('SELECT id, activity_id, kind, title, filename, mime, size_bytes, created_at FROM evidence ORDER BY id'),
    all('SELECT id, title, event_date, place, notes FROM calendar_events ORDER BY event_date, id'),
    all("SELECT id, title, owner_name, due_date, status FROM tasks ORDER BY (status = 'Done'), due_date IS NULL, due_date, id"),
    all("SELECT id, part, material, grams, status FROM print_jobs ORDER BY (status = 'Done'), id"),
  ]);
  const group = (rows, key, val) => { const m = new Map(); for (const r of rows) { if (!m.has(r[key])) m.set(r[key], []); m.get(r[key]).push(r[val]); } return m; };
  const gAt = group(at, 'activity_id', 'team_id'), gAh = group(ah, 'activity_id', 'helped_team_id'), gEt = group(et, 'entry_id', 'team_id');
  const eByAct = new Map(); for (const e of entries) { e.team_ids = gEt.get(e.id) || []; if (!eByAct.has(e.activity_id)) eByAct.set(e.activity_id, []); eByAct.get(e.activity_id).push(e); }
  const vByAct = new Map(); for (const v of ev) { if (!vByAct.has(v.activity_id)) vByAct.set(v.activity_id, []); vByAct.get(v.activity_id).push(v); }
  const activities = acts.map((a) => {
    const es = eByAct.get(a.id) || [];
    return { ...a, team_ids: gAt.get(a.id) || [], helped_team_ids: gAh.get(a.id) || [], entries: es,
      approved_minutes: es.filter((e) => e.status === 'approved').reduce((s, e) => s + e.minutes, 0),
      pending_entries: es.filter((e) => e.status === 'pending').length, evidence: vByAct.get(a.id) || [] };
  });
  return { teams, students, helped_teams: helped, activities, calendar, tasks, prints };
}

async function stats(env) {
  const one = (sql) => env.DB.prepare(sql).first();
  const all = async (sql) => (await env.DB.prepare(sql).all()).results;
  const totals = await one(`SELECT
    (SELECT COUNT(*) FROM activities WHERE status = 'approved') AS activities,
    (SELECT COALESCE(SUM(minutes), 0) FROM v_entry_hours) / 60.0 AS hours,
    (SELECT COALESCE(SUM(people_reached), 0) FROM activities WHERE status = 'approved') AS people_reached,
    (SELECT COALESCE(SUM(other_teams_helped), 0) FROM activities WHERE status = 'approved') AS teams_helped,
    (SELECT COUNT(*) FROM students WHERE active = 1) AS students,
    (SELECT COUNT(*) FROM activities WHERE status = 'pending') AS pending_activities,
    (SELECT COUNT(*) FROM hour_entries WHERE status = 'pending') AS pending_hours`);
  totals.hours = round2(totals.hours);
  const teams = await all('SELECT * FROM v_team_stats ORDER BY hours DESC, activities DESC, people_reached DESC, teams_helped DESC');
  let rank = 0, last = '';
  teams.forEach((t, i) => { t.hours = round2(t.hours); const sig = [t.hours, t.activities, t.people_reached, t.teams_helped].join('|'); if (sig !== last) { rank = i + 1; last = sig; } t.rank = rank; });
  const r2 = (rows) => rows.map((r) => ({ ...r, hours: round2(r.hours) }));
  return { totals, team_ranking: teams, by_month: r2(await all('SELECT * FROM v_hours_by_month ORDER BY month')),
    by_type: r2(await all('SELECT * FROM v_hours_by_type ORDER BY hours DESC')),
    top_students: r2(await all('SELECT * FROM v_hours_by_student ORDER BY hours DESC LIMIT 20')) };
}

const EXPORTS = {
  activities: 'SELECT * FROM v_activity_summary ORDER BY activity_date',
  hour_entries: `SELECT e.id, e.activity_id, a.name AS activity, a.activity_date, COALESCE(s.name, e.submitted_name) AS student,
    ROUND(e.minutes / 60.0, 2) AS hours, e.status, (SELECT GROUP_CONCAT(t.program || ' ' || t.number, '; ') FROM hour_entry_teams h JOIN teams t ON t.id = h.team_id WHERE h.entry_id = e.id) AS teams
    FROM hour_entries e JOIN activities a ON a.id = e.activity_id LEFT JOIN students s ON s.id = e.student_id ORDER BY a.activity_date`,
  students: 'SELECT * FROM v_hours_by_student ORDER BY hours DESC',
  teams: 'SELECT * FROM v_team_stats ORDER BY hours DESC',
  months: 'SELECT * FROM v_hours_by_month ORDER BY month',
  types: 'SELECT * FROM v_hours_by_type ORDER BY hours DESC',
};
function csv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v) => { v = v == null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

// ---------- activities ----------
async function saveActivity(env, b, id) {
  const f = {};
  if (id == null || b.name !== undefined) f.name = str(b.name, 2, 120, 'Activity name');
  if (id == null || b.type !== undefined) f.type_id = await typeId(env, b.type);
  if (id == null || b.date !== undefined) f.activity_date = dateStr(b.date);
  if (id == null || b.people_reached !== undefined) f.people_reached = Math.round(num(b.people_reached ?? 0, 0, 1e7, 'People reached'));
  if (id == null || b.other_teams_helped !== undefined) f.other_teams_helped = Math.round(num(b.other_teams_helped ?? 0, 0, 1e5, 'Other teams helped'));
  if (b.location_text !== undefined) f.location_text = str(b.location_text, 0, 200, 'Location');
  const teams = ids(b.team_ids), helped = ids(b.helped_team_ids);
  await mustExist(env, 'teams', teams); await mustExist(env, 'helped_teams', helped);
  if (id == null) {
    const keys = Object.keys(f);
    const r = await q(env, `INSERT INTO activities(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...keys.map((k) => f[k])).run();
    id = r.meta.last_row_id;
  } else if (Object.keys(f).length) {
    await q(env, `UPDATE activities SET ${Object.keys(f).map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...Object.values(f), id).run();
  }
  const ops = [];
  if (b.team_ids !== undefined || b.helped_team_ids === undefined) {
    ops.push(q(env, 'DELETE FROM activity_teams WHERE activity_id = ?', id), ...teams.map((t) => q(env, 'INSERT INTO activity_teams VALUES (?,?)', id, t)));
  }
  if (b.helped_team_ids !== undefined) {
    ops.push(q(env, 'DELETE FROM activity_helped_teams WHERE activity_id = ?', id), ...helped.map((t) => q(env, 'INSERT INTO activity_helped_teams VALUES (?,?)', id, t)));
  }
  if (ops.length) await env.DB.batch(ops);
  return id;
}

async function reviewHour(env, id, b) {
  const e = await q(env, 'SELECT * FROM hour_entries WHERE id = ?', id).first();
  if (!e) bad('Not found', 404);
  if (!STATUSES.includes(b.status)) bad('Bad status');
  let sid = e.student_id;
  if (b.status === 'approved') {
    if (b.student_id) {
      const s = await q(env, 'SELECT id FROM students WHERE id = ?', Number(b.student_id)).first();
      if (!s) bad('Student not found'); sid = s.id;
    } else if (!sid) {
      const name = e.submitted_name.trim(), key = name.toLowerCase();
      const s = await q(env, 'SELECT id FROM students WHERE name_key = ?', key).first();
      if (s) sid = s.id; else sid = (await q(env, 'INSERT INTO students(name, name_key) VALUES (?,?)', name, key).run()).meta.last_row_id;
    }
  }
  await q(env, "UPDATE hour_entries SET status = ?, student_id = ?, reviewed_at = datetime('now') WHERE id = ?", b.status, sid, id).run();
}

async function addEvidence(request, env, activityId) {
  if (!await q(env, 'SELECT id FROM activities WHERE id = ?', activityId).first()) bad('Activity not found', 404);
  let form; try { form = await request.formData(); } catch { bad('Send a form with a file'); }
  const file = form.get('file');
  if (!file || typeof file === 'string') bad('Choose a file');
  if (file.size > MAX_FILE) bad('That file is over 1.4 MB. Photos are shrunk by the app. For a large PDF, shrink it first.');
  if (!FILE_TYPES.has(file.type)) bad('Allowed files: photos (JPEG, PNG, WebP, GIF), PDF, Word .docx and text');
  const kind = KINDS.includes(form.get('kind')) ? form.get('kind') : 'Document';
  const title = str(form.get('title') || file.name, 1, 120, 'Title');
  const r = await q(env, 'INSERT INTO evidence(activity_id, kind, title, filename, mime, size_bytes, data_b64) VALUES (?,?,?,?,?,?,?)',
    activityId, kind, title, String(file.name).slice(0, 120), file.type, file.size, toB64(await file.arrayBuffer())).run();
  return json({ id: r.meta.last_row_id }, 201);
}

// ---------- router ----------
async function route(request, env) {
  const url = new URL(request.url), p = url.pathname.replace(/\/+$/, ''), m = request.method;
  let x;
  if (p === '/api/login' && m === 'POST') return login(request, env);
  if (p === '/api/config' && m === 'GET') return json({ map_key: env.LOCATIONIQ_MAP_KEY || null });
  if (p === '/api/public/teams' && m === 'GET') return json((await env.DB.prepare('SELECT id, program, number, name FROM teams WHERE active = 1 ORDER BY program, number').all()).results);
  if (p === '/api/public/activities' && m === 'GET') return json((await env.DB.prepare(
    "SELECT a.id, a.name, t.name AS type, a.activity_date AS date FROM activities a JOIN activity_types t ON t.id = a.type_id WHERE a.status != 'rejected' ORDER BY a.activity_date DESC, a.id DESC LIMIT 200").all()).results);
  if (p === '/api/public/hours' && m === 'POST') {
    const ip = await ipKey(request);
    if (await tooMany(env, ip, 'hours', 20, 3600)) bad('Too many submissions. Try again later.', 429);
    const b = await body(request);
    const act = await q(env, "SELECT id FROM activities WHERE id = ? AND status != 'rejected'", Number(b.activity_id)).first();
    if (!act) bad('Choose an activity');
    const name = str(b.name, 2, 80, 'Your name');
    const minutes = Math.round(num(b.hours, 0.25, 24, 'Hours') * 60);
    const teams = ids(b.team_ids);
    if (!teams.length) bad('Choose at least one team');
    await mustExist(env, 'teams', teams);
    const key = rand();
    const r = await q(env, 'INSERT INTO hour_entries(activity_id, submitted_name, minutes, note, edit_key_hash) VALUES (?,?,?,?,?)', act.id, name, minutes, str(b.note || '', 0, 200, 'Note'), await sha(key)).run();
    await env.DB.batch(teams.map((t) => q(env, 'INSERT INTO hour_entry_teams VALUES (?,?)', r.meta.last_row_id, t)));
    await note(env, ip, 'hours');
    return json({ ok: true, id: r.meta.last_row_id, key }, 201);
  }
  if (p === '/api/public/mine' && m === 'POST') {
    const b = await body(request), out = [];
    for (const k of (Array.isArray(b.entries) ? b.entries.slice(0, 50) : [])) {
      const e = await ownEntry(env, Number(k && k.id), k && k.key);
      if (e) out.push(await entryView(env, e.id));
    }
    return json(out.sort((a, c) => c.id - a.id));
  }
  if ((x = p.match(/^\/api\/public\/hours\/(\d+)$/)) && (m === 'PATCH' || m === 'DELETE')) {
    const id = Number(x[1]), b = await body(request), e = await ownEntry(env, id, b.key);
    if (!e) bad('That record was not found on this device', 404);
    if (m === 'DELETE') { await q(env, 'DELETE FROM hour_entries WHERE id = ?', id).run(); return json({ ok: true }); }
    const ip = await ipKey(request);
    if (await tooMany(env, ip, 'hours', 40, 3600)) bad('Too many changes. Try again later.', 429);
    const act = await q(env, "SELECT id FROM activities WHERE id = ? AND status != 'rejected'", Number(b.activity_id)).first();
    if (!act) bad('Choose an activity');
    const minutes = Math.round(num(b.hours, 0.25, 24, 'Hours') * 60), teams = ids(b.team_ids);
    if (!teams.length) bad('Choose at least one team');
    await mustExist(env, 'teams', teams);
    await env.DB.batch([
      q(env, "UPDATE hour_entries SET activity_id = ?, minutes = ?, note = ?, status = 'pending', reviewed_at = NULL WHERE id = ?", act.id, minutes, str(b.note || '', 0, 200, 'Note'), id),
      q(env, 'DELETE FROM hour_entry_teams WHERE entry_id = ?', id),
      ...teams.map((t) => q(env, 'INSERT INTO hour_entry_teams VALUES (?,?)', id, t)),
    ]);
    await note(env, ip, 'hours');
    return json({ ok: true });
  }

  const role = await who(env, request);
  if (p === '/api/logout' && m === 'POST') {
    const h = request.headers.get('Authorization') || '';
    if (h.startsWith('Bearer ')) await q(env, 'DELETE FROM auth_sessions WHERE token_hash = ?', await sha(h.slice(7))).run();
    return json({ ok: true });
  }
  if (p === '/api/data' && m === 'GET') { need(role, 'impact'); return json({ role, ...await allData(env) }); }
  if (p === '/api/stats' && m === 'GET') { need(role, 'impact'); return json(await stats(env)); }
  if ((x = p.match(/^\/api\/export\/(\w+)\.csv$/)) && m === 'GET') {
    need(role, 'mentor');
    if (!EXPORTS[x[1]]) bad('Unknown export', 404);
    const rows = (await env.DB.prepare(EXPORTS[x[1]]).all()).results;
    return new Response(csv(rows), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${x[1]}.csv"` } });
  }
  if (p === '/api/geocode' && m === 'GET') {
    need(role, 'impact');
    const g = await geocode(env, String(url.searchParams.get('q') || '').slice(0, 200));
    return json(g || { error: 'No match, or maps are not set up' });
  }

  if (p === '/api/activities' && m === 'POST') { need(role, 'impact'); return json({ id: await saveActivity(env, await body(request)) }, 201); }
  if ((x = p.match(/^\/api\/activities\/(\d+)$/))) {
    const id = Number(x[1]);
    if (m === 'PATCH') { need(role, 'impact'); await saveActivity(env, await body(request), id); return json({ ok: true }); }
    if (m === 'DELETE') { need(role, 'mentor'); await q(env, 'DELETE FROM activities WHERE id = ?', id).run(); return json({ ok: true }); }
  }
  if ((x = p.match(/^\/api\/activities\/(\d+)\/review$/)) && m === 'POST') {
    need(role, 'mentor'); const b = await body(request);
    if (!STATUSES.includes(b.status)) bad('Bad status');
    await q(env, "UPDATE activities SET status = ?, mentor_comment = ?, reviewed_at = datetime('now') WHERE id = ?", b.status, str(b.comment || '', 0, 300, 'Comment'), Number(x[1])).run();
    return json({ ok: true });
  }
  if ((x = p.match(/^\/api\/activities\/(\d+)\/evidence$/)) && m === 'POST') { need(role, 'impact'); return addEvidence(request, env, Number(x[1])); }
  if ((x = p.match(/^\/api\/evidence\/(\d+)\/file$/)) && m === 'GET') {
    need(role, 'impact');
    const e = await q(env, 'SELECT mime, filename, data_b64 FROM evidence WHERE id = ?', Number(x[1])).first();
    if (!e) bad('Not found', 404);
    const inline = e.mime.startsWith('image/') || e.mime === 'application/pdf';
    return new Response(fromB64(e.data_b64), { headers: { 'Content-Type': e.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${e.filename.replace(/[^\w.\- ]/g, '_')}"` } });
  }
  if ((x = p.match(/^\/api\/evidence\/(\d+)$/)) && m === 'DELETE') { need(role, 'mentor'); await q(env, 'DELETE FROM evidence WHERE id = ?', Number(x[1])).run(); return json({ ok: true }); }
  if ((x = p.match(/^\/api\/hours\/(\d+)\/review$/)) && m === 'POST') { need(role, 'mentor'); await reviewHour(env, Number(x[1]), await body(request)); return json({ ok: true }); }

  if (p === '/api/students' && m === 'POST') {
    need(role, 'mentor'); const name = str((await body(request)).name, 2, 80, 'Name');
    try { return json({ id: (await q(env, 'INSERT INTO students(name, name_key) VALUES (?,?)', name, name.toLowerCase()).run()).meta.last_row_id }, 201); }
    catch { return bad('That student is already listed', 409); }
  }
  if ((x = p.match(/^\/api\/students\/(\d+)$/)) && m === 'DELETE') { need(role, 'mentor'); await q(env, 'DELETE FROM students WHERE id = ?', Number(x[1])).run(); return json({ ok: true }); }
  if (p === '/api/teams' && m === 'POST') {
    need(role, 'mentor'); const b = await body(request);
    try { return json({ id: (await q(env, 'INSERT INTO teams(program, number, name) VALUES (?,?,?)', program(b.program), str(b.number, 1, 12, 'Number'), str(b.name, 2, 80, 'Name')).run()).meta.last_row_id }, 201); }
    catch (e) { if (e instanceof HttpError) throw e; return bad('That team is already listed', 409); }
  }
  if ((x = p.match(/^\/api\/teams\/(\d+)$/)) && m === 'DELETE') { need(role, 'mentor'); await q(env, 'DELETE FROM teams WHERE id = ?', Number(x[1])).run(); return json({ ok: true }); }

  if (p === '/api/helped-teams' && m === 'POST') {
    need(role, 'mentor'); const b = await body(request);
    const loc = str(b.location_text || '', 0, 200, 'Location'), g = loc ? await geocode(env, loc) : null;
    try {
      const r = await q(env, "INSERT INTO helped_teams(program, number, name, location_text, lat, lng, geocoded_at, contact_email, notes) VALUES (?,?,?,?,?,?,?,?,?)",
        program(b.program), str(b.number, 1, 12, 'Number'), str(b.name, 2, 80, 'Name'), loc, g ? g.lat : null, g ? g.lng : null, g ? new Date().toISOString() : null,
        str(b.contact_email || '', 0, 120, 'Email'), str(b.notes || '', 0, 300, 'Notes')).run();
      return json({ id: r.meta.last_row_id, geocoded: !!g }, 201);
    } catch (e) { if (e instanceof HttpError) throw e; return bad('That team is already listed', 409); }
  }
  if ((x = p.match(/^\/api\/helped-teams\/(\d+)$/))) {
    const id = Number(x[1]);
    if (m === 'DELETE') { need(role, 'mentor'); await q(env, 'DELETE FROM helped_teams WHERE id = ?', id).run(); return json({ ok: true }); }
    if (m === 'PATCH') {
      need(role, 'mentor'); const b = await body(request), cur = await q(env, 'SELECT * FROM helped_teams WHERE id = ?', id).first();
      if (!cur) bad('Not found', 404);
      const loc = b.location_text !== undefined ? str(b.location_text, 0, 200, 'Location') : cur.location_text;
      let lat = cur.lat, lng = cur.lng, at = cur.geocoded_at;
      if (loc !== cur.location_text) { const g = loc ? await geocode(env, loc) : null; lat = g ? g.lat : null; lng = g ? g.lng : null; at = g ? new Date().toISOString() : null; }
      await q(env, 'UPDATE helped_teams SET program=?, number=?, name=?, location_text=?, lat=?, lng=?, geocoded_at=?, contact_email=?, notes=? WHERE id = ?',
        program(b.program ?? cur.program), str(b.number ?? cur.number, 1, 12, 'Number'), str(b.name ?? cur.name, 2, 80, 'Name'), loc, lat, lng, at,
        str(b.contact_email ?? cur.contact_email ?? '', 0, 120, 'Email'), str(b.notes ?? cur.notes ?? '', 0, 300, 'Notes'), id).run();
      return json({ ok: true });
    }
  }
  if ((x = p.match(/^\/api\/(calendar|tasks|prints)(?:\/(\d+))?$/))) {
    need(role, 'impact');
    const cfg = SIMPLE[x[1]];
    if (m === 'POST' && !x[2]) {
      const o = cleanSimple(cfg.fields, await body(request), false), k = Object.keys(o);
      const r = await q(env, `INSERT INTO ${cfg.table}(${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...k.map((c) => o[c])).run();
      return json({ id: r.meta.last_row_id }, 201);
    }
    if (m === 'PATCH' && x[2]) {
      const o = cleanSimple(cfg.fields, await body(request), true), k = Object.keys(o);
      if (k.length) await q(env, `UPDATE ${cfg.table} SET ${k.map((c) => c + ' = ?').join(', ')} WHERE id = ?`, ...k.map((c) => o[c]), Number(x[2])).run();
      return json({ ok: true });
    }
    if (m === 'DELETE' && x[2]) { await q(env, `DELETE FROM ${cfg.table} WHERE id = ?`, Number(x[2])).run(); return json({ ok: true }); }
  }
  return bad('Not found', 404);
}

function corsHeaders(request, env) {
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin');
  const h = { 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Vary': 'Origin' };
  if (allowed.includes('*')) h['Access-Control-Allow-Origin'] = '*';
  else if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try { res = await route(request, env); }
    catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      res = json({ error: e instanceof HttpError ? e.message : 'Something went wrong' }, e instanceof HttpError ? e.status : 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};
