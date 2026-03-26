import type { DbContext, CommandRecord, CommandBusInterface } from './types';

export class CommandBus implements CommandBusInterface {
  constructor(private db: DbContext) {}

  submit(module: string, type: string, payload: unknown): string {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db.run(
      `INSERT INTO commands (id, module, type, payload, status, result, created_at, completed_at)
       VALUES (?, ?, ?, ?, 'pending', NULL, ?, NULL)`,
      [id, module, type, JSON.stringify(payload), now],
    );

    return id;
  }

  getCommand(id: string): CommandRecord | undefined {
    return this.db.queryOne<CommandRecord>('SELECT * FROM commands WHERE id = ?', [id]);
  }

  complete(id: string, result: unknown): void {
    this.db.run(
      `UPDATE commands SET status = 'completed', result = ?, completed_at = ? WHERE id = ?`,
      [JSON.stringify(result), new Date().toISOString(), id],
    );
  }

  fail(id: string, error: string): void {
    this.db.run(
      `UPDATE commands SET status = 'failed', result = ?, completed_at = ? WHERE id = ?`,
      [JSON.stringify({ error }), new Date().toISOString(), id],
    );
  }

  cancel(id: string): void {
    this.db.run(
      `UPDATE commands SET status = 'cancelled', completed_at = ? WHERE id = ? AND status = 'pending'`,
      [new Date().toISOString(), id],
    );
  }

  getPending(module: string, type?: string): CommandRecord[] {
    if (type !== undefined) {
      return this.db.query<CommandRecord>(
        `SELECT * FROM commands WHERE module = ? AND type = ? AND status = 'pending'`,
        [module, type],
      );
    }
    return this.db.query<CommandRecord>(
      `SELECT * FROM commands WHERE module = ? AND status = 'pending'`,
      [module],
    );
  }
}
