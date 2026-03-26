import { Router } from 'express';
import type { ModuleDefinition } from '../../platform/types';
import { migrations } from './migrations';
import { registerRoutes, pollGitHub } from './routes';

export const githubPRTrackerModule: ModuleDefinition = {
  name: 'github-pr-tracker',
  displayName: 'GitHub PR Tracker',
  version: '1.0.0',
  widget: { minWidth: 3, minHeight: 4, defaultWidth: 5, defaultHeight: 6 },
  configSchema: {
    githubToken: { type: 'string', secret: true, title: 'Personal Access Token' },
    username: { type: 'string', title: 'GitHub Username' },
    repos: { type: 'array', items: { type: 'string' }, title: 'Repos (owner/name)' },
    pollIntervalMs: { type: 'number', default: 300000, title: 'Poll Interval (ms)' },
  },
  registerMigrations: () => migrations,
  registerRoutes(router, ctx) {
    registerRoutes(router, ctx);
  },
  poll: {
    defaultIntervalMs: 300000,
    handler: pollGitHub,
  },
};
