import type { ModuleDefinition, ModuleContext, SchedulerHandle } from './types';

interface ScheduledModule {
  module: ModuleDefinition;
  ctx: ModuleContext;
  intervalId: NodeJS.Timeout;
  intervalMs: number;
}

export class Scheduler {
  private scheduled: Map<string, ScheduledModule> = new Map();

  registerModule(module: ModuleDefinition, ctx: ModuleContext): SchedulerHandle {
    if (!module.poll) {
      // Return a no-op handle if there's no poll config
      return {
        updateInterval: (_ms: number) => {
          // no-op
        },
      };
    }

    const poll = module.poll;
    const intervalMs = poll.defaultIntervalMs;

    const runPoll = () => {
      poll.handler(ctx).catch((err: unknown) => {
        ctx.logger.error('Poll handler error', err);
      });
    };

    const intervalId = setInterval(runPoll, intervalMs);

    const entry: ScheduledModule = {
      module,
      ctx,
      intervalId,
      intervalMs,
    };

    this.scheduled.set(module.name, entry);

    const handle: SchedulerHandle = {
      updateInterval: (newMs: number) => {
        const current = this.scheduled.get(module.name);
        if (!current) return;

        clearInterval(current.intervalId);
        const newIntervalId = setInterval(runPoll, newMs);
        current.intervalId = newIntervalId;
        current.intervalMs = newMs;
      },
    };

    return handle;
  }

  stopAll(): void {
    for (const entry of this.scheduled.values()) {
      clearInterval(entry.intervalId);
    }
    this.scheduled.clear();
  }
}
