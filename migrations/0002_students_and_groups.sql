-- Students can sign in (only to log hours). Sessions are short-lived, so the table is simply rebuilt.
DROP TABLE auth_sessions;
CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('student','impact','mentor')),
  expires_at INTEGER NOT NULL);

-- Projects page: sessions can be put in a named group, and groups or sessions pinned to the top.
CREATE TABLE activity_groups (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  pinned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
ALTER TABLE activities ADD COLUMN group_id INTEGER REFERENCES activity_groups(id) ON DELETE SET NULL;
ALTER TABLE activities ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
