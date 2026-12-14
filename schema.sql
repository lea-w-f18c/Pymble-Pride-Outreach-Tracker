-- Pymble Pride Outreach Tracker: Cloudflare D1 (SQLite) schema.
-- Every fact lives in its own table, so it can be counted, grouped and exported.
-- Time is stored as whole MINUTES. Dates are text like 2026-12-14. Statuses are
-- 'pending', 'approved' or 'rejected'. Only approved rows count in statistics.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS activity_types (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
INSERT OR IGNORE INTO activity_types(name) VALUES
 ('Event'),('Mentoring'),('Volunteering'),('Meeting'),('Published resource'),
 ('Industry connection'),('Support evidence'),('Donation'),('Event assistance');

-- OUR teams (the ones hours and activities count for)
CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY,
  program TEXT NOT NULL CHECK (program IN ('FRC','FTC','FLL','FGC','Other')),
  number TEXT NOT NULL, name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (program, number));
INSERT OR IGNORE INTO teams(program, number, name) VALUES
 ('FRC','6510','Pymble Pride'),('FTC','23636','Pymble Bees');

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));

-- teams we have HELPED (other teams), with a place for the map
CREATE TABLE IF NOT EXISTS helped_teams (
  id INTEGER PRIMARY KEY,
  program TEXT NOT NULL CHECK (program IN ('FRC','FTC','FLL','FGC','Other')),
  number TEXT NOT NULL, name TEXT NOT NULL,
  location_text TEXT, lat REAL, lng REAL, geocoded_at TEXT,
  contact_email TEXT, notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (program, number));

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  type_id INTEGER NOT NULL REFERENCES activity_types(id),
  activity_date TEXT NOT NULL CHECK (activity_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  people_reached INTEGER NOT NULL DEFAULT 0 CHECK (people_reached >= 0),
  other_teams_helped INTEGER NOT NULL DEFAULT 0 CHECK (other_teams_helped >= 0),
  location_text TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  mentor_comment TEXT, reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(activity_date);

-- which of OUR teams an activity counts for (many-to-many)
CREATE TABLE IF NOT EXISTS activity_teams (
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  PRIMARY KEY (activity_id, team_id));

-- which OTHER teams an activity helped (many-to-many)
CREATE TABLE IF NOT EXISTS activity_helped_teams (
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  helped_team_id INTEGER NOT NULL REFERENCES helped_teams(id) ON DELETE CASCADE,
  PRIMARY KEY (activity_id, helped_team_id));

-- one row per student claim of time on an activity
CREATE TABLE IF NOT EXISTS hour_entries (
  id INTEGER PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  submitted_name TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 1440),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  edit_key_hash TEXT, -- lets a student edit their own claim from the device that sent it
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')), reviewed_at TEXT);
CREATE INDEX IF NOT EXISTS idx_entries_activity ON hour_entries(activity_id);

-- the team(s) a student's hours count for (a student can pick several)
CREATE TABLE IF NOT EXISTS hour_entry_teams (
  entry_id INTEGER NOT NULL REFERENCES hour_entries(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, team_id));

CREATE TABLE IF NOT EXISTS evidence (
  id INTEGER PRIMARY KEY,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('Letter','Photo','Press','Document')),
  title TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL, data_b64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_evidence_activity ON evidence(activity_id);

-- calendar, workshop tasks and 3D printing queue
CREATE TABLE IF NOT EXISTS calendar_events (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL,
  event_date TEXT NOT NULL CHECK (event_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  place TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, owner_name TEXT, due_date TEXT,
  status TEXT NOT NULL DEFAULT 'To do' CHECK (status IN ('To do','Doing','Done')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS print_jobs (
  id INTEGER PRIMARY KEY, part TEXT NOT NULL, material TEXT, grams REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Queued' CHECK (status IN ('Queued','Printing','Done')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));

-- sign-in and abuse protection
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('impact','mentor')),
  expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts (ip_hash TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_attempts ON login_attempts(ip_hash, kind, at);

-- ===== statistics views (approved activities and approved hours only) =====
DROP VIEW IF EXISTS v_entry_hours;
CREATE VIEW v_entry_hours AS
  SELECT e.id AS entry_id, e.activity_id, e.student_id, e.minutes,
         a.activity_date, a.type_id
  FROM hour_entries e JOIN activities a ON a.id = e.activity_id
  WHERE e.status = 'approved' AND a.status = 'approved';

DROP VIEW IF EXISTS v_team_stats;
CREATE VIEW v_team_stats AS
  SELECT t.id AS team_id, t.program, t.number, t.name,
    (SELECT COUNT(*) FROM activity_teams k JOIN activities a ON a.id = k.activity_id
       WHERE k.team_id = t.id AND a.status = 'approved') AS activities,
    (SELECT COALESCE(SUM(a.people_reached), 0) FROM activity_teams k JOIN activities a ON a.id = k.activity_id
       WHERE k.team_id = t.id AND a.status = 'approved') AS people_reached,
    (SELECT COALESCE(SUM(a.other_teams_helped), 0) FROM activity_teams k JOIN activities a ON a.id = k.activity_id
       WHERE k.team_id = t.id AND a.status = 'approved') AS teams_helped,
    (SELECT COALESCE(SUM(x.minutes), 0) FROM hour_entry_teams h JOIN v_entry_hours x ON x.entry_id = h.entry_id
       WHERE h.team_id = t.id) / 60.0 AS hours
  FROM teams t WHERE t.active = 1;

DROP VIEW IF EXISTS v_hours_by_student;
CREATE VIEW v_hours_by_student AS
  SELECT s.id AS student_id, s.name, COALESCE(SUM(x.minutes), 0) / 60.0 AS hours,
         COUNT(DISTINCT x.activity_id) AS activities
  FROM students s LEFT JOIN v_entry_hours x ON x.student_id = s.id
  WHERE s.active = 1 GROUP BY s.id;

DROP VIEW IF EXISTS v_hours_by_month;
CREATE VIEW v_hours_by_month AS
  SELECT substr(activity_date, 1, 7) AS month, SUM(minutes) / 60.0 AS hours,
         COUNT(DISTINCT activity_id) AS activities
  FROM v_entry_hours GROUP BY 1;

DROP VIEW IF EXISTS v_hours_by_type;
CREATE VIEW v_hours_by_type AS
  SELECT t.name AS type, COALESCE(SUM(x.minutes), 0) / 60.0 AS hours,
         (SELECT COUNT(*) FROM activities a WHERE a.type_id = t.id AND a.status = 'approved') AS activities
  FROM activity_types t LEFT JOIN v_entry_hours x ON x.type_id = t.id GROUP BY t.id;

DROP VIEW IF EXISTS v_activity_summary;
CREATE VIEW v_activity_summary AS
  SELECT a.id AS activity_id, a.name, ty.name AS type, a.activity_date, a.status,
         a.people_reached, a.other_teams_helped,
         (SELECT COUNT(*) FROM activity_helped_teams h WHERE h.activity_id = a.id) AS listed_teams_helped,
         (SELECT GROUP_CONCAT(t.program || ' ' || t.number, '; ') FROM activity_teams k
            JOIN teams t ON t.id = k.team_id WHERE k.activity_id = a.id) AS counts_for,
         COALESCE((SELECT SUM(e.minutes) FROM hour_entries e WHERE e.activity_id = a.id AND e.status = 'approved'), 0) / 60.0 AS approved_hours,
         (SELECT COUNT(*) FROM hour_entries e WHERE e.activity_id = a.id AND e.status = 'approved') AS approved_entries
  FROM activities a JOIN activity_types ty ON ty.id = a.type_id;
