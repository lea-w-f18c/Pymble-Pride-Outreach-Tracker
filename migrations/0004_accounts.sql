-- Individual accounts: a username and password for each person, instead of shared codes.
-- role: what they can do with the data (students can only log hours, and only for themselves).
-- admin_level: 0 = none, 1 = admin (manages accounts), 2 = super admin (also manages admins).
-- Super admins are never created or changed through the app, only by the first sign-in (see README).
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student','impact','mentor')),
  admin_level INTEGER NOT NULL DEFAULT 0 CHECK (admin_level IN (0,1,2)),
  student_id INTEGER UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));

-- Sessions now belong to a user. Everyone is signed out once, and removing a user ends their sessions.
DROP TABLE auth_sessions;
CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL);
CREATE INDEX idx_sessions_user ON auth_sessions(user_id);
