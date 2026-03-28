import type { Router } from 'express';
import type { ModuleContext } from '../../platform/types';

interface SessionRow {
  id: string;
  agent_type: string;
  display_name: string | null;
  status: string;
  cwd: string | null;
  started_at: string;
  last_activity_at: string | null;
  metadata: string | null;
  last_error: string | null;
}

export function registerRoutes(router: Router, ctx: ModuleContext): void {
  // Track pending permission-request commands per session. When PostToolUse fires
  // after the tool executes, any still-pending permission command means the user
  // responded via the terminal (not DM), so we auto-cancel it to dismiss the prompt.
  const pendingPermissionsBySession = new Map<string, string>(); // sessionId → commandId
  const permissionCommandSession = new Map<string, string>();    // commandId → sessionId

  function trackPermission(sessionId: string, commandId: string): void {
    pendingPermissionsBySession.set(sessionId, commandId);
    permissionCommandSession.set(commandId, sessionId);
  }

  function untrackPermission(commandId: string): void {
    const sessionId = permissionCommandSession.get(commandId);
    if (sessionId) {
      pendingPermissionsBySession.delete(sessionId);
      permissionCommandSession.delete(commandId);
    }
  }

  function cancelPermissionForSession(sessionId: string): void {
    const commandId = pendingPermissionsBySession.get(sessionId);
    if (!commandId) return;
    const cmd = ctx.commandBus.getCommand(commandId);
    if (cmd?.status === 'pending') {
      ctx.commandBus.cancel(commandId);
      ctx.sse.emit('input-cancelled', { commandId });
    }
    untrackPermission(commandId);
  }

  // GET /sessions
  router.get('/sessions', (_req, res) => {
    try {
      const sessions = ctx.db.query<SessionRow>(
        `SELECT * FROM mod_agent_tracker_sessions ORDER BY last_activity_at DESC`,
      );
      res.json(sessions);
    } catch (err) {
      ctx.logger.error('GET /sessions failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /sessions — upsert a session
  router.post('/sessions', (req, res) => {
    try {
      const { id, agentType, displayName, cwd, metadata } = req.body as {
        id: string;
        agentType: string;
        displayName?: string;
        cwd?: string;
        metadata?: unknown;
      };

      if (!id || !agentType) {
        res.status(400).json({ error: 'id and agentType are required' });
        return;
      }

      const now = new Date().toISOString();
      const existing = ctx.db.queryOne<SessionRow>(
        `SELECT * FROM mod_agent_tracker_sessions WHERE id = ?`,
        [id],
      );

      if (existing) {
        ctx.db.run(
          `UPDATE mod_agent_tracker_sessions
           SET agent_type = ?, display_name = ?, cwd = ?, status = 'active', last_activity_at = ?, metadata = ?
           WHERE id = ?`,
          [
            agentType,
            displayName ?? existing.display_name,
            cwd ?? existing.cwd,
            now,
            metadata !== undefined ? JSON.stringify(metadata) : existing.metadata,
            id,
          ],
        );
      } else {
        ctx.db.run(
          `INSERT INTO mod_agent_tracker_sessions
           (id, agent_type, display_name, status, cwd, started_at, last_activity_at, metadata, last_error)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?, NULL)`,
          [id, agentType, displayName ?? null, cwd ?? null, now, now, metadata !== undefined ? JSON.stringify(metadata) : null],
        );
      }

      const session = ctx.db.queryOne<SessionRow>(
        `SELECT * FROM mod_agent_tracker_sessions WHERE id = ?`,
        [id],
      );
      ctx.sse.emit('session-updated', session);
      res.status(200).json(session);
    } catch (err) {
      ctx.logger.error('POST /sessions failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // PATCH /sessions/:id
  router.patch('/sessions/:id', (req, res) => {
    try {
      const { id } = req.params;
      const existing = ctx.db.queryOne<SessionRow>(
        `SELECT * FROM mod_agent_tracker_sessions WHERE id = ?`,
        [id],
      );

      if (!existing) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }

      const allowedFields = ['status', 'last_activity_at', 'last_error', 'metadata'] as const;
      const setClauses: string[] = [];
      const values: unknown[] = [];

      for (const field of allowedFields) {
        if (field in req.body) {
          setClauses.push(`${field} = ?`);
          values.push(field === 'metadata' ? JSON.stringify(req.body[field]) : req.body[field]);
        }
      }

      if (setClauses.length > 0) {
        values.push(id);
        ctx.db.run(
          `UPDATE mod_agent_tracker_sessions SET ${setClauses.join(', ')} WHERE id = ?`,
          values,
        );
      }

      const session = ctx.db.queryOne<SessionRow>(
        `SELECT * FROM mod_agent_tracker_sessions WHERE id = ?`,
        [id],
      );
      ctx.sse.emit('session-updated', session);

      // PostToolUse fires after the tool executes (after permission was decided).
      // If a permission-request command is still pending at this point, the user
      // responded via the terminal rather than Developer Matrix — cancel it.
      if (req.body.hookEvent === 'PostToolUse') {
        cancelPermissionForSession(id);
      }

      res.json(session);
    } catch (err) {
      ctx.logger.error('PATCH /sessions/:id failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // DELETE /sessions/:id
  router.delete('/sessions/:id', (req, res) => {
    try {
      const { id } = req.params;
      const existing = ctx.db.queryOne(
        `SELECT 1 FROM mod_agent_tracker_sessions WHERE id = ?`,
        [id],
      );

      if (!existing) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }

      ctx.db.run(`DELETE FROM mod_agent_tracker_sessions WHERE id = ?`, [id]);
      ctx.sse.emit('session-deleted', { id });
      res.status(200).json({ id });
    } catch (err) {
      ctx.logger.error('DELETE /sessions/:id failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /commands
  router.post('/commands', (req, res) => {
    try {
      const { type, payload } = req.body as { type: string; payload: unknown };

      if (!type) {
        res.status(400).json({ error: 'type is required' });
        return;
      }

      const commandId = ctx.commandBus.submit('agent-tracker', type, payload);

      if (type === 'request-input' || type === 'permission-request') {
        ctx.sse.emit('input-requested', { type, commandId, ...(payload as Record<string, unknown>) });
      }

      if (type === 'permission-request') {
        const sessionId = (payload as Record<string, unknown>)?.sessionId as string | undefined;
        if (sessionId) trackPermission(sessionId, commandId);
      }

      res.status(201).json({ commandId });
    } catch (err) {
      ctx.logger.error('POST /commands failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /commands/:id
  router.get('/commands/:id', (req, res) => {
    try {
      const { id } = req.params;
      const command = ctx.commandBus.getCommand(id);

      if (!command) {
        res.status(404).json({ error: 'Command not found' });
        return;
      }

      res.json(command);
    } catch (err) {
      ctx.logger.error('GET /commands/:id failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /commands/:id/cancel
  router.post('/commands/:id/cancel', (req, res) => {
    try {
      const { id } = req.params;
      const command = ctx.commandBus.getCommand(id);

      if (!command) {
        res.status(404).json({ error: 'Command not found' });
        return;
      }

      if (command.status !== 'pending') {
        res.status(409).json({ error: `Command is already ${command.status}` });
        return;
      }

      ctx.commandBus.cancel(id);
      untrackPermission(id);
      ctx.sse.emit('input-cancelled', { commandId: id });
      res.status(200).json({ ok: true });
    } catch (err) {
      ctx.logger.error('POST /commands/:id/cancel failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /commands/:id/respond
  router.post('/commands/:id/respond', (req, res) => {
    try {
      const { id } = req.params;
      const { response } = req.body as { response: unknown };

      const command = ctx.commandBus.getCommand(id);
      if (!command) {
        res.status(404).json({ error: 'Command not found' });
        return;
      }

      ctx.commandBus.complete(id, { userInput: response });
      untrackPermission(id);

      // Mark the session active so the card reflects the agent is running again.
      try {
        const payload = JSON.parse(command.payload) as Record<string, unknown>;
        const sessionId = payload.sessionId as string | undefined;
        if (sessionId) {
          const now = new Date().toISOString();
          ctx.db.run(
            `UPDATE mod_agent_tracker_sessions SET status = 'active', last_activity_at = ? WHERE id = ?`,
            [now, sessionId],
          );
          const updated = ctx.db.queryOne<SessionRow>(
            `SELECT * FROM mod_agent_tracker_sessions WHERE id = ?`,
            [sessionId],
          );
          if (updated) ctx.sse.emit('session-updated', updated);
        }
      } catch {
        // non-critical — session status update is best-effort
      }

      ctx.sse.emit('input-responded', { commandId: id });
      res.status(200).json({ ok: true });
    } catch (err) {
      ctx.logger.error('POST /commands/:id/respond failed', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}
