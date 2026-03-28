import type { AgentSession, CommandRecord } from '../../shared/types';

const BASE = '/api/modules/agent-tracker';

export async function getSessions(): Promise<AgentSession[]> {
  const res = await fetch(`${BASE}/sessions`);
  if (!res.ok) {
    throw new Error(`getSessions failed: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<AgentSession[]>;
}

export async function deleteSession(id: string): Promise<void> {
  const res = await fetch(`${BASE}/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`deleteSession failed: ${res.status} ${res.statusText}`);
  }
}

export async function getCommand(id: string): Promise<CommandRecord> {
  const res = await fetch(`${BASE}/commands/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(`getCommand failed: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<CommandRecord>;
}

export async function patchSession(id: string, body: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${BASE}/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`patchSession failed: ${res.status} ${res.statusText}`);
  }
}

export async function respondToCommand(commandId: string, response: string): Promise<void> {
  const res = await fetch(`${BASE}/commands/${encodeURIComponent(commandId)}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response }),
  });
  if (!res.ok) {
    throw new Error(`respondToCommand failed: ${res.status} ${res.statusText}`);
  }
}
