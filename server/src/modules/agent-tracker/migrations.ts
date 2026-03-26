import type { Migration } from '../../platform/types';

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'create_sessions_table',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS mod_agent_tracker_sessions (
          id TEXT PRIMARY KEY,
          agent_type TEXT NOT NULL,
          display_name TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          cwd TEXT,
          started_at TEXT NOT NULL,
          last_activity_at TEXT,
          metadata TEXT,
          last_error TEXT
        )
      `);
    },
    down(db) {
      db.exec(`DROP TABLE IF EXISTS mod_agent_tracker_sessions`);
    },
  },
];
