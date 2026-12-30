import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import migration002 from './migrations/002_geo_columns.js';
import migration003 from './migrations/003_international.js';
import migration004 from './migrations/004_session_revocation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * JavaScript migrations that need procedural checks (SQLite cannot express
 * "ADD COLUMN IF NOT EXISTS"). SQL migrations in migrations/*.sql are discovered automatically.
 */
const JS_MIGRATIONS = {
  '002_geo_columns.js': migration002,
  '003_international.js': migration003,
  '004_session_revocation.js': migration004,
};

/**
 * Applies pending migrations in filename order and records them in schema_migrations.
 * Every migration is idempotent and non-destructive: safe to run on an existing database
 * created before the geographical system was added. Each migration runs in its own transaction.
 */
export function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id         TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /\.(sql|js)$/.test(f))
    .sort();
  const applied = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id));
  const ran = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const apply = db.transaction(() => {
      if (file.endsWith('.sql')) {
        db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
      } else {
        const migration = JS_MIGRATIONS[file];
        if (!migration) throw new Error(`No migration function registered for ${file}`);
        migration(db);
      }
      db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run(file);
    });
    apply();
    ran.push(file);
  }
  return ran;
}

/** Lists migration files and whether they have been applied (used by `npm run geo:status`). */
export function migrationStatus(db) {
  const applied = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id));
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /\.(sql|js)$/.test(f))
    .sort()
    .map((id) => ({ id, applied: applied.has(id) }));
}
