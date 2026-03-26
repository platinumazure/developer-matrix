import type { Migration } from '../../platform/types';

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'create_pulls_table',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS mod_github_pr_tracker_pulls (
          id TEXT PRIMARY KEY,
          repo TEXT NOT NULL,
          pr_number INTEGER NOT NULL,
          title TEXT,
          state TEXT,
          author TEXT,
          reviewers TEXT,
          ci_status TEXT,
          last_comment_at TEXT,
          last_review_at TEXT,
          url TEXT,
          raw_json TEXT,
          fetched_at TEXT
        )
      `);
    },
    down(db) {
      db.exec(`DROP TABLE IF EXISTS mod_github_pr_tracker_pulls`);
    },
  },
];
