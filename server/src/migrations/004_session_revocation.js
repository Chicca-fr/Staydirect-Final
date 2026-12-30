/**
 * Migration 004 — server-side session revocation (non-destructive).
 *
 * Adds:
 *  - users.token_version   — incremented on logout and password change; tokens carry the version
 *                            they were issued with, so every older token is rejected.
 *  - users.password_changed_at — optional timestamp used to invalidate tokens issued before a
 *                            password change.
 *  - sessions              — a small audit log of sign-in and sign-out events (who, when, from
 *                            which user agent). Revocation itself lives on the user row.
 *
 * Existing rows keep valid sessions: token_version starts at 0 and tokens issued before this
 * migration carry no `tv`, which is treated as 0.
 */

function hasColumn(db, table, name) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name);
}

export default function migration004(db) {
  if (!hasColumn(db, 'users', 'token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }
  if (!hasColumn(db, 'users', 'password_changed_at')) {
    db.exec('ALTER TABLE users ADD COLUMN password_changed_at TEXT');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event        TEXT    NOT NULL CHECK (event IN ('login', 'register', 'logout', 'password_change')),
      token_version INTEGER NOT NULL DEFAULT 0,
      user_agent   TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, created_at);
  `);
}
