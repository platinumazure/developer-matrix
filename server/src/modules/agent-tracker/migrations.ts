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
  {
    version: 2,
    name: 'rename_agent_type_add_agent_name_model_drop_metadata',
    up(db) {
      db.exec(`
        CREATE TABLE mod_agent_tracker_sessions_new (
          id TEXT PRIMARY KEY,
          agent_app TEXT NOT NULL,
          agent_name TEXT,
          display_name TEXT,
          model TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          cwd TEXT,
          started_at TEXT NOT NULL,
          last_activity_at TEXT,
          last_error TEXT
        );
        INSERT INTO mod_agent_tracker_sessions_new
          (id, agent_app, agent_name, display_name, model, status, cwd, started_at, last_activity_at, last_error)
        SELECT id, agent_type, NULL, display_name, NULL, status, cwd, started_at, last_activity_at, last_error
        FROM mod_agent_tracker_sessions;
        DROP TABLE mod_agent_tracker_sessions;
        ALTER TABLE mod_agent_tracker_sessions_new RENAME TO mod_agent_tracker_sessions;
      `);
    },
    down(db) {
      db.exec(`
        CREATE TABLE mod_agent_tracker_sessions_old (
          id TEXT PRIMARY KEY,
          agent_type TEXT NOT NULL,
          display_name TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          cwd TEXT,
          started_at TEXT NOT NULL,
          last_activity_at TEXT,
          metadata TEXT,
          last_error TEXT
        );
        INSERT INTO mod_agent_tracker_sessions_old
          (id, agent_type, display_name, status, cwd, started_at, last_activity_at, metadata, last_error)
        SELECT id, agent_app, display_name, status, cwd, started_at, last_activity_at, NULL, last_error
        FROM mod_agent_tracker_sessions;
        DROP TABLE mod_agent_tracker_sessions;
        ALTER TABLE mod_agent_tracker_sessions_old RENAME TO mod_agent_tracker_sessions;
      `);
    },
  },
];
