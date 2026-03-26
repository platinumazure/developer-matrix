import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import path from 'path';
import type { DbContext } from './types';

const dbPath = process.env.DB_PATH ?? path.join(process.cwd(), 'dev-matrix.db');
const sqlite = new DatabaseSync(dbPath);

// Enable WAL mode for better concurrent read performance
sqlite.exec('PRAGMA journal_mode=WAL');
sqlite.exec('PRAGMA foreign_keys=ON');

function toSQLInputValues(params: unknown[]): SQLInputValue[] {
  return params as SQLInputValue[];
}

export const db: DbContext = {
  query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
    const stmt = sqlite.prepare(sql);
    return stmt.all(...toSQLInputValues(params)) as T[];
  },

  queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T | undefined {
    const stmt = sqlite.prepare(sql);
    return stmt.get(...toSQLInputValues(params)) as T | undefined;
  },

  run(sql: string, params: unknown[] = []): { changes: number | bigint; lastInsertRowid: number | bigint } {
    const stmt = sqlite.prepare(sql);
    const result = stmt.run(...toSQLInputValues(params));
    return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
  },

  exec(sql: string): void {
    sqlite.exec(sql);
  },

  transaction<T>(fn: (db: DbContext) => T): T {
    // node:sqlite doesn't expose a transaction wrapper — use manual BEGIN/COMMIT
    sqlite.exec('BEGIN');
    try {
      const result = fn(this);
      sqlite.exec('COMMIT');
      return result;
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }
  },
};
