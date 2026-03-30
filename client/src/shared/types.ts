export interface SSEEvent {
  module: string;
  type: string;
  data: unknown;
}

export interface ModuleInfo {
  name: string;
  displayName: string;
  version: string;
  widget: {
    minWidth: number;
    minHeight: number;
    maxWidth?: number;
    maxHeight?: number;
    defaultWidth: number;
    defaultHeight: number;
  };
  configSchema: Record<string, unknown>;
  enabled: boolean;
}

export interface CommandRecord {
  id: string;
  module: string;
  type: string;
  payload: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  result: string | null;
  created_at: string;
  completed_at: string | null;
}

// Agent tracker types
export interface AgentSession {
  id: string;
  agent_app: string;
  agent_name: string | null;
  display_name: string | null;
  model: string | null;
  status: 'active' | 'waiting' | 'stopped';
  cwd: string | null;
  started_at: string;
  last_activity_at: string | null;
  last_error: string | null;
}

export interface InputRequest {
  commandId: string;
  sessionId: string;
  prompt: string;
  context?: string;
  type?: 'request-input' | 'permission-request';
  toolName?: string;
}

// GitHub PR types
export interface PullRequest {
  id: string;
  repo: string;
  pr_number: string;
  title: string | null;
  state: string | null;
  author: string | null;
  reviewers: string | null;
  ci_status: string | null;
  last_comment_at: string | null;
  last_review_at: string | null;
  url: string | null;
  fetched_at: string | null;
}

/**
 * Returns a human-readable relative time string, e.g. "2m ago", "3h ago", "just now".
 */
export function timeAgo(date: string | null | undefined): string {
  if (!date) return '';
  const now = Date.now();
  const then = new Date(date).getTime();
  if (isNaN(then)) return '';
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
