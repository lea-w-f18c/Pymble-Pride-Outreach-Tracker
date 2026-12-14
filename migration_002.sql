-- Run this ONLY if you already created the database from the first schema.sql.
-- (A brand new database should use the full schema.sql instead.)
ALTER TABLE hour_entries ADD COLUMN edit_key_hash TEXT;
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
