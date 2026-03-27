import type { DbContext, ModuleDefinition, ModuleContext } from './types';
import type { SSEHub } from './sseHub';
import type { CommandBus } from './commandBus';
import type { Scheduler } from './scheduler';
import { runModuleMigrations } from './migrations';
import { createConfigReader } from './config';
import { createLogger } from './logger';

interface LoadedModule {
  definition: ModuleDefinition;
  ctx: ModuleContext;
}

export class ModuleLoader {
  private modules: Map<string, LoadedModule> = new Map();

  constructor(
    private db: DbContext,
    private sseHub: SSEHub,
    private commandBus: CommandBus,
    private scheduler: Scheduler,
  ) {}

  register(definition: ModuleDefinition): void {
    runModuleMigrations(this.db, definition);

    const now = new Date().toISOString();
    const existing = this.db.queryOne(
      `SELECT 1 FROM modules WHERE name = ?`,
      [definition.name],
    );

    if (existing) {
      this.db.run(
        `UPDATE modules SET display_name = ? WHERE name = ?`,
        [definition.displayName, definition.name],
      );
    } else {
      this.db.run(
        `INSERT INTO modules (name, display_name, enabled, registered_at) VALUES (?, ?, 1, ?)`,
        [definition.name, definition.displayName, now],
      );
    }

    const logger = createLogger(definition.name);
    const config = createConfigReader(this.db, definition.name);
    const sse = this.sseHub.createEmitter(definition.name);

    const ctx: ModuleContext = {
      db: this.db,
      sse,
      config,
      logger,
      scheduler: { updateInterval: (_ms: number) => {} }, // placeholder replaced below
      commandBus: this.commandBus,
    };

    const schedulerHandle = this.scheduler.registerModule(definition, ctx);
    ctx.scheduler = schedulerHandle;

    definition.onStart?.(ctx);

    this.modules.set(definition.name, { definition, ctx });
  }

  getAll(): LoadedModule[] {
    return Array.from(this.modules.values());
  }

  get(name: string): LoadedModule | undefined {
    return this.modules.get(name);
  }
}
