import { Router } from 'express';
import type { ModuleDefinition } from '../../platform/types';
import { migrations } from './migrations';
import { registerRoutes } from './routes';

export const agentTrackerModule: ModuleDefinition = {
  name: 'agent-tracker',
  displayName: 'Agent Tracker',
  version: '1.0.0',
  widget: { minWidth: 3, minHeight: 4, defaultWidth: 4, defaultHeight: 6 },
  configSchema: {},
  registerMigrations: () => migrations,
  onStart(ctx) {
    ctx.db.run(`DELETE FROM mod_agent_tracker_sessions`);
  },
  registerRoutes(router, ctx) {
    registerRoutes(router, ctx);
  },
};
