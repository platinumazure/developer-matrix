import type { DbContext, ModuleDefinition } from './types';

export function runPlatformMigrations(db: DbContext): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS platform_migrations (
      module TEXT NOT NULL,
      version INTEGER NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      PRIMARY KEY (module, version)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS modules (
      name TEXT PRIMARY KEY,
      display_name TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      registered_at TEXT
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS module_configs (
      module TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT,
      is_secret INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT,
      PRIMARY KEY (module, key)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS commands (
      id TEXT PRIMARY KEY,
      module TEXT NOT NULL,
      type TEXT NOT NULL,
      payload TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      result TEXT,
      created_at TEXT,
      completed_at TEXT
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS dashboard_layout (
      id TEXT PRIMARY KEY,
      layout TEXT,
      updated_at TEXT
    )
  `);
}

export function runModuleMigrations(db: DbContext, module: ModuleDefinition): void {
  const migrations = module.registerMigrations();
  if (migrations.length === 0) return;

  const row = db.queryOne<{ maxVersion: number | null }>(
    `SELECT MAX(version) as maxVersion FROM platform_migrations WHERE module = ?`,
    [module.name],
  );

  const appliedVersion = row?.maxVersion ?? 0;

  const pending = migrations
    .filter((m) => m.version > appliedVersion)
    .sort((a, b) => a.version - b.version);

  if (pending.length === 0) return;

  db.transaction((txDb) => {
    for (const migration of pending) {
      migration.up(txDb);
      txDb.run(
        `INSERT INTO platform_migrations (module, version, name, applied_at) VALUES (?, ?, ?, ?)`,
        [module.name, migration.version, migration.name, new Date().toISOString()],
      );
    }
  });
}
