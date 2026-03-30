#!/usr/bin/env node
// Claude Code hook: fires on all hook events, routes to Developer Matrix.
//
// Handles:
//   SessionStart      — upsert session (create)
//   UserPromptSubmit  — upsert session (reset to active when user sends a message)
//   PreToolUse        — activity heartbeat (async)
//   PostToolUse       — activity heartbeat (async)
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

import { readFileSync, writeFileSync, appendFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LOG_FILE = join(tmpdir(), 'dm-hook.log');
function log(msg) {
  appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`);
}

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
const agentName = payload.agent_type ?? null;  // Claude Code's named agent (their field is confusingly named agent_type)
const model = payload.model ?? null;

log(`${hookEventName || '(no event)'} session=${sessionId.slice(0, 8)} tool=${payload.tool_name ?? ''} cwd=${cwd}`);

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

async function put(path, body) {
  const res = await fetch(`${MATRIX_URL}${path}`, {
    method: 'PUT',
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
// If a previous session left a pending command (e.g. server restarted), cancel
// it now. Only runs on clean session boundaries (SessionStart/Stop/SessionEnd).

async function cancelStaleCommand() {
  if (!existsSync(pendingCmdFile)) return;
  let staleId;
  try {
    staleId = readFileSync(pendingCmdFile, 'utf8').trim();
  } catch {
    return;
  }
  rmSync(pendingCmdFile, { force: true });
  if (staleId) {
    await post(`/api/modules/agent-tracker/commands/${staleId}/cancel`, {}).catch(() => null);
  }
}

// ── Poll for command result ───────────────────────────────────────────────────

async function pollCommand(commandId) {
  log(`pollCommand start commandId=${commandId} timeout=${POLL_TIMEOUT}ms`);
  const deadline = Date.now() + POLL_TIMEOUT;
  let iteration = 0;
  while (Date.now() < deadline) {
    iteration++;
    let cmd;
    try {
      cmd = await get(`/api/modules/agent-tracker/commands/${commandId}`);
    } catch (err) {
      log(`pollCommand get error iteration=${iteration} err=${err}`);
      break;
    }
    log(`pollCommand iteration=${iteration} status=${cmd?.status ?? 'null'}`);
    if (!cmd) break;

    if (cmd.status === 'completed') {
      rmSync(pendingCmdFile, { force: true });
      log(`pollCommand completed result=${JSON.stringify(cmd.result)}`);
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
  log(`pollCommand timed out after ${iteration} iterations`);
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
  log(`submitAndPoll type=${type} response=${JSON.stringify(data)}`);
  if (!data?.commandId) return null;

  writeFileSync(pendingCmdFile, data.commandId, 'utf8');
  return pollCommand(data.commandId);
}

// ── Main ──────────────────────────────────────────────────────────────────────

const serverUp = await isServerUp();
log(`serverUp=${serverUp}`);
if (!serverUp) {
  rmSync(pendingCmdFile, { force: true });
  process.exit(0);
}

// Only cancel stale commands on session boundaries. PreToolUse/PostToolUse fire
// concurrently with PermissionRequest and must not cancel each other. Terminal
// responses are handled server-side via PostToolUse heartbeat auto-cancel.
const shouldCancelStale = hookEventName === 'SessionStart' || hookEventName === 'Stop' || hookEventName === 'SessionEnd';
if (shouldCancelStale) {
  await cancelStaleCommand();
}

// SessionStart — full upsert with all available fields
if (hookEventName === 'SessionStart') {
  await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    agentApp: 'claude-code',
    agentName,
    model,
    displayName: cwd ? cwd.replace(/\\/g, '/').split('/').filter(Boolean).pop() : sessionId.slice(0, 8),
    cwd,
  }).catch(() => null);
  process.exit(0);
}

// UserPromptSubmit — reset to active
if (hookEventName === 'UserPromptSubmit') {
  await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    agentApp: 'claude-code',
    cwd,
    status: 'active',
  }).catch(() => null);
  process.exit(0);
}

// SessionEnd — delete session
if (hookEventName === 'SessionEnd') {
  await del(`/api/modules/agent-tracker/sessions/${sessionId}`).catch(() => null);
  process.exit(0);
}

// Stop — mark session stopped
if (hookEventName === 'Stop') {
  await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    agentApp: 'claude-code',
    status: 'stopped',
    last_error: message || undefined,
  }).catch(() => null);
  process.exit(0);
}

// PreToolUse — activity heartbeat
if (hookEventName === 'PreToolUse') {
  await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    agentApp: 'claude-code',
    cwd,
  }).catch(() => null);
  process.exit(0);
}

// PostToolUse — activity heartbeat + permission auto-cancel trigger
if (hookEventName === 'PostToolUse') {
  await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
    agentApp: 'claude-code',
    cwd,
    hookEvent: 'PostToolUse',
  }).catch(() => null);
  process.exit(0);
}

// PermissionRequest — mark waiting, block for user decision, return as hookSpecificOutput
if (hookEventName === 'PermissionRequest') {
  try {
    const toolName = payload.tool_name ?? '';
    const toolInput = payload.tool_input ?? {};

    await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
      agentApp: 'claude-code',
      cwd,
      status: 'waiting',
    }).catch(() => null);

    log(`PermissionRequest starting submitAndPoll for tool=${toolName}`);
    const result = await submitAndPoll('permission-request', {
      sessionId,
      toolName,
      prompt: `Allow ${toolName}?`,
      context: toolInput ? JSON.stringify(toolInput, null, 2) : cwd,
    });

    log(`PermissionRequest submitAndPoll returned status=${result?.status}`);
    if (result?.status === 'completed') {
      const resultData = typeof result.result === 'string' ? JSON.parse(result.result) : result.result;
      const raw = String(resultData?.userInput ?? resultData?.decision ?? '').toLowerCase().trim();
      const decision = ['allow', 'deny', 'ask'].includes(raw) ? raw
        : ['yes', 'y', 'ok', 'sure', 'approve', 'permitted'].includes(raw) ? 'allow'
        : ['no', 'n', 'block', 'reject', 'deny'].includes(raw) ? 'deny'
        : 'ask';
      log(`PermissionRequest decision=${decision} (raw=${raw})`);
      const output = decision === 'deny'
        ? { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message: 'Denied via Developer Matrix', interrupt: false } } }
        : { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } };
      process.stdout.write(JSON.stringify(output));
    }

    // Reset to active for any non-dashboard outcome (timeout, cancelled, failed, null).
    // Dashboard responds are handled server-side in POST /commands/:id/respond.
    if (result?.status !== 'completed') {
      await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
        agentApp: 'claude-code',
        status: 'active',
      }).catch(() => null);
    }
  } catch (err) {
    log(`PermissionRequest error: ${err}`);
    await put(`/api/modules/agent-tracker/sessions/${sessionId}`, {
      agentApp: 'claude-code',
      status: 'active',
    }).catch(() => null);
  }
  process.exit(0);
}

// Unknown event — no-op
process.exit(0);
