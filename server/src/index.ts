import express from 'express';
import cors from 'cors';
import { db } from './platform/db';
import { runPlatformMigrations } from './platform/migrations';
import { SSEHub } from './platform/sseHub';
import { CommandBus } from './platform/commandBus';
import { Scheduler } from './platform/scheduler';
import { ModuleLoader } from './platform/moduleLoader';
import { agentTrackerModule } from './modules/agent-tracker/index';
import { githubPRTrackerModule } from './modules/github-pr-tracker/index';

function main() {
  // Run platform migrations before anything else
  runPlatformMigrations(db);

  const sseHub = new SSEHub();
  const commandBus = new CommandBus(db);
  const scheduler = new Scheduler();
  const moduleLoader = new ModuleLoader(db, sseHub, commandBus, scheduler);

  // Register all modules
  moduleLoader.register(agentTrackerModule);
  moduleLoader.register(githubPRTrackerModule);

  const app = express();
  app.use(cors());
  app.use(express.json());

  // Mount module-specific routes
  for (const { definition, ctx } of moduleLoader.getAll()) {
    const router = express.Router();
    definition.registerRoutes(router, ctx);
    app.use(`/api/modules/${definition.name}`, router);
  }

  // GET /api/modules — list all registered modules
  app.get('/api/modules', (_req, res) => {
    const modules = moduleLoader.getAll().map(({ definition }) => {
      const row = db.queryOne<{ enabled: number }>(
        `SELECT enabled FROM modules WHERE name = ?`,
        [definition.name],
      );
      return {
        name: definition.name,
        displayName: definition.displayName,
        version: definition.version,
        widget: definition.widget,
        configSchema: definition.configSchema,
        hasPoll: Boolean(definition.poll),
        enabled: row ? row.enabled === 1 : true,
      };
    });
    res.json(modules);
  });

  // PUT /api/modules/:name/enabled — toggle a module on or off
  app.put('/api/modules/:name/enabled', (req, res) => {
    const entry = moduleLoader.get(req.params.name);
    if (!entry) {
      res.status(404).json({ error: 'Module not found' });
      return;
    }

    const { enabled } = req.body as { enabled: boolean };
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'enabled must be a boolean' });
      return;
    }

    try {
      db.run(`UPDATE modules SET enabled = ? WHERE name = ?`, [enabled ? 1 : 0, req.params.name]);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/modules/:name/config — list config keys, redact secrets
  app.get('/api/modules/:name/config', (req, res) => {
    const entry = moduleLoader.get(req.params.name);
    if (!entry) {
      res.status(404).json({ error: 'Module not found' });
      return;
    }

    try {
      const rows = db.query<{ key: string; value: string; is_secret: number }>(
        `SELECT key, value, is_secret FROM module_configs WHERE module = ?`,
        [req.params.name],
      );

      const result: Record<string, unknown> = {};
      for (const row of rows) {
        result[row.key] = row.is_secret ? '***' : JSON.parse(row.value);
      }

      res.json(result);
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // PUT /api/modules/:name/config — set config keys
  app.put('/api/modules/:name/config', async (req, res) => {
    const entry = moduleLoader.get(req.params.name);
    if (!entry) {
      res.status(404).json({ error: 'Module not found' });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const { definition, ctx } = entry;

      for (const [key, value] of Object.entries(body)) {
        const schemaEntry = definition.configSchema[key] as { secret?: boolean } | undefined;
        const isSecret = schemaEntry?.secret === true;
        await ctx.config.set(key, value, isSecret);
      }

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /api/modules/:name/poll — trigger a manual poll
  app.post('/api/modules/:name/poll', (req, res) => {
    const entry = moduleLoader.get(req.params.name);
    if (!entry) {
      res.status(404).json({ error: 'Module not found' });
      return;
    }

    const { definition, ctx } = entry;
    if (!definition.poll) {
      res.status(400).json({ error: 'Module does not have a poll handler' });
      return;
    }

    definition.poll.handler(ctx).catch((err: unknown) => {
      ctx.logger.error('Manual poll triggered from API failed', err);
    });

    res.status(202).json({ ok: true });
  });

  // GET /api/dashboard/layout
  app.get('/api/dashboard/layout', (_req, res) => {
    try {
      const row = db.queryOne<{ layout: string }>(`SELECT layout FROM dashboard_layout WHERE id = 'default'`);
      if (!row) {
        res.json(null);
        return;
      }
      res.json(JSON.parse(row.layout));
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // PUT /api/dashboard/layout
  app.put('/api/dashboard/layout', (req, res) => {
    try {
      const layout = JSON.stringify(req.body);
      const now = new Date().toISOString();

      const existing = db.queryOne(`SELECT 1 FROM dashboard_layout WHERE id = 'default'`);
      if (existing) {
        db.run(`UPDATE dashboard_layout SET layout = ?, updated_at = ? WHERE id = 'default'`, [layout, now]);
      } else {
        db.run(`INSERT INTO dashboard_layout (id, layout, updated_at) VALUES ('default', ?, ?)`, [layout, now]);
      }

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/events — SSE endpoint
  app.get('/api/events', (req, res) => {
    sseHub.addClient(req, res);
  });

  const port = process.env.PORT ?? 3001;
  app.listen(port, () => {
    console.log(`[server] Developer Matrix server running on port ${port}`);
  });
}

try {
  main();
} catch (err) {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
}
