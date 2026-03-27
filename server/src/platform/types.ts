import type { Router } from 'express';

export interface DbContext {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): T | undefined;
  run(sql: string, params?: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  exec(sql: string): void;
  transaction<T>(fn: (db: DbContext) => T): T;
}

export interface SSEEmitter {
  emit(type: string, data: unknown): void;
}

export interface ModuleConfigReader {
  get<T = string>(key: string): Promise<T | undefined>;
  getRequired<T = string>(key: string): Promise<T>;
  set(key: string, value: unknown, isSecret?: boolean): Promise<void>;
}

export interface SchedulerHandle {
  updateInterval(intervalMs: number): void;
}

export interface Logger {
  info(msg: string, ...args: unknown[]): void;
  warn(msg: string, ...args: unknown[]): void;
  error(msg: string, ...args: unknown[]): void;
  debug(msg: string, ...args: unknown[]): void;
}

export interface CommandBusInterface {
  submit(module: string, type: string, payload: unknown): string;
  getCommand(id: string): CommandRecord | undefined;
  complete(id: string, result: unknown): void;
  fail(id: string, error: string): void;
  cancel(id: string): void;
  getPending(module: string, type?: string): CommandRecord[];
}

export interface ModuleContext {
  db: DbContext;
  sse: SSEEmitter;
  config: ModuleConfigReader;
  logger: Logger;
  scheduler: SchedulerHandle;
  commandBus: CommandBusInterface;
}

export interface Migration {
  version: number;
  name: string;
  up(db: DbContext): void;
  down(db: DbContext): void;
}

export interface WidgetConstraints {
  minWidth: number;
  minHeight: number;
  maxWidth?: number;
  maxHeight?: number;
  defaultWidth: number;
  defaultHeight: number;
}

export interface ModuleDefinition {
  name: string;
  displayName: string;
  version: string;
  widget: WidgetConstraints;
  configSchema: Record<string, unknown>;
  registerRoutes(router: Router, ctx: ModuleContext): void;
  registerMigrations(): Migration[];
  onStart?(ctx: ModuleContext): void;
  poll?: {
    defaultIntervalMs: number;
    handler(ctx: ModuleContext): Promise<void>;
  };
}

export interface CommandRecord {
  id: string;
  module: string;
  type: string;
  payload: string; // JSON
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  result: string | null; // JSON
  created_at: string;
  completed_at: string | null;
}
