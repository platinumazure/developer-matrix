import type { PullRequest } from '../../shared/types';

const BASE = '/api/modules/github-pr-tracker';

export async function getPulls(): Promise<PullRequest[]> {
  const res = await fetch(`${BASE}/pulls`);
  if (!res.ok) {
    throw new Error(`getPulls failed: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<PullRequest[]>;
}

export async function triggerPoll(): Promise<void> {
  const res = await fetch(`${BASE}/poll`, { method: 'POST' });
  if (!res.ok) {
    throw new Error(`triggerPoll failed: ${res.status} ${res.statusText}`);
  }
}
