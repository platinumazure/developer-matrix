#!/usr/bin/env node
// Claude Code hook: fires on all hook events, routes to Developer Matrix.
//
// Handles:
//   SessionStart      — upsert session (create)
//   PreToolUse        — activity heartbeat (async)
//   PostToolUse       — activity heartbeat (async)
//   Notification      — blocks for user input via command bus
//   PermissionRequest — blocks for user permission decision via command bus
//   Stop              — mark session stopped
//   SessionEnd        — delete session
//
// If the user responds directly in Claude Code (bypassing the dashboard), the
// next hook invocation cancels the stale pending command so the dashboard
// dismisses the input prompt automatically.
//
// Environment variables (optional overrides):
//   DEVELOPER_MATRIX_URL          — base URL of the server (default: http://localhost:3001)
//   DEVELOPER_MATRIX_POLL_INTERVAL — ms between polls (default: 2000)
//   DEVELOPER_MATRIX_POLL_TIMEOUT  — ms before giving up on input (default: 300000)

import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MATRIX_URL = process.env.DEVELOPER_MATRIX_URL ?? 'http://localhost:3001';
const POLL_INTERVAL = parseInt(process.env.DEVELOPER_MATRIX_POLL_INTERVAL ?? '2000', 10);
const POLL_TIMEOUT = parseInt(process.env.DEVELOPER_MATRIX_POLL_TIMEOUT ?? '300000', 10);

// Read stdin
const input = readFileSync(0, 'utf8').trim();
let payload;
try {
  payload = JSON.parse(input);
} catch {
  process.exit(0);
}

const hookEventName = payload.hook_event_name ?? '';
const sessionId = payload.session_id ?? '';
const message = payload.message ?? '';
const cwd = payload.cwd ?? '';

if (!sessionId) process.exit(0);

const pendingCmdFile = join(tmpdir(), `dm-cmd-${sessionId}`);

// ── Helpers ──────────────────────────────────────────────────────────────────

async function post(path, body) {
  const res = await fetch(`${MATRIX_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function get(path) {
  const res = await fetch(`${MATRIX_URL}${path}`);
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function patch(path, body) {
  const res = await fetch(`${MATRIX_URL}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function del(path) {
  const res = await fetch(`${MATRIX_URL}${path}`, { method: 'DELETE' });
  return res.ok;
}

async function isServerUp() {
  try {
    const res = await fetch(`${MATRIX_URL}/api/modules`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Stale command cancellation ────────────────────────────────────────────────
// If the user responded directly in Claude Code, a previous Notification/
// PermissionRequest hook may have left a pending command in the database.
// Cancel it now so the dashboard dismisses the input prompt.

async function cancelStaleCommand() {
  if (!existsSync(pendingCmdFile)) return;
  let staleId;
  try {
    staleId = readFileSync(pendingCmdFile, 'utf8').trim();
  } catch {
    // ignore
  }
  rmSync(pendingCmdFile, { force: true });
  if (staleId) {
    await post(`/api/modules/agent-tracker/commands/${staleId}/cancel`, {}).catch(() => null);
  }
}

// ── Poll for command result ───────────────────────────────────────────────────

async function pollCommand(commandId) {
  const deadline = Date.now() + POLL_TIMEOUT;
  while (Date.now() < deadline) {
    const cmd = await get(`/api/modules/agent-tracker/commands/${commandId}`);
    if (!cmd) break;

    if (cmd.status === 'completed') {
      rmSync(pendingCmdFile, { force: true });
      return { status: 'completed', result: cmd.result };
    }
    if (cmd.status === 'failed') {
      rmSync(pendingCmdFile, { force: true });
      return { status: 'failed' };
    }
    if (cmd.status === 'cancelled') {
      rmSync(pendingCmdFile, { force: true });
      return { status: 'cancelled' };
    }

    await sleep(POLL_INTERVAL);
  }

  // Timed out
  await post(`/api/modules/agent-tracker/commands/${commandId}/cancel`, {}).catch(() => null);
  rmSync(pendingCmdFile, { force: true });
  return { status: 'timeout' };
}

// ── Submit a command and poll, returning the result ───────────────────────────

async function submitAndPoll(type, commandPayload) {
  const data = await post('/api/modules/agent-tracker/commands', {
    type,
    payload: commandPayload,
  });
  if (!data?.commandId) return null;

  writeFileSync(pendingCmdFile, data.commandId, 'utf8');
  return pollCommand(data.commandId);
}

// ── Main ──────────────────────────────────────────────────────────────────────

if (!(await isServerUp())) {
  rmSync(pendingCmdFile, { force: true });
  process.exit(0);
}

await cancelStaleCommand();

// Upsert session on every event so sessions are created even if SessionStart
// was missed (e.g. hooks added after the session started).
if (hookEventName !== 'SessionEnd') {
  await post('/api/modules/agent-tracker/sessions', {
    id: sessionId,
    agentType: 'claude-code',
    displayName: cwd ? cwd.split(/[\\/]/).pop() : sessionId.slice(0, 8),
    cwd,
    metadata: { hookPayload: payload },
  }).catch(() => null);
}

// SessionStart — session already upserted above, nothing more to do
if (hookEventName === 'SessionStart') {
  process.exit(0);
}

// SessionEnd — delete session
if (hookEventName === 'SessionEnd') {
  await del(`/api/modules/agent-tracker/sessions/${sessionId}`).catch(() => null);
  process.exit(0);
}

// Stop — mark session stopped
if (hookEventName === 'Stop') {
  await patch(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    status: 'stopped',
    last_error: message || undefined,
  }).catch(() => null);
  process.exit(0);
}

// PreToolUse / PostToolUse — activity heartbeat
if (hookEventName === 'PreToolUse' || hookEventName === 'PostToolUse') {
  await patch(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    last_activity_at: new Date().toISOString(),
  }).catch(() => null);
  process.exit(0);
}

// Notification — block for user input, write response to stdout
if (hookEventName === 'Notification') {
  const result = await submitAndPoll('request-input', {
    sessionId,
    prompt: message || payload.message || '',
    context: { cwd, hookPayload: payload },
  });

  if (result?.status === 'completed') {
    const userInput = result.result?.userInput ?? '';
    process.stdout.write(String(userInput));
  }
  process.exit(0);
}

// PermissionRequest — block for user decision, return as hookSpecificOutput
if (hookEventName === 'PermissionRequest') {
  const toolName = payload.tool_name ?? '';
  const toolInput = payload.tool_input ?? {};

  const result = await submitAndPoll('permission-request', {
    sessionId,
    prompt: `Allow ${toolName}?`,
    toolName,
    toolInput,
    context: { cwd, hookPayload: payload },
  });

  if (result?.status === 'completed') {
    const decision = result.result?.decision ?? 'ask';
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PermissionRequest',
        permissionDecision: decision,
      },
    }));
  }
  process.exit(0);
}

// Unknown event — no-op
process.exit(0);
