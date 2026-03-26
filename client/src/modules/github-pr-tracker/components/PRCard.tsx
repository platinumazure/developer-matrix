import React from 'react';
import type { PullRequest } from '../../../shared/types';
import { timeAgo } from '../../../shared/types';

interface PRCardProps {
  pull: PullRequest;
}

type CIStatus = string | null;
type PRState = string | null;

function CIStatusBadge({ status }: { status: CIStatus }): JSX.Element | null {
  if (!status) return null;

  const lower = status.toLowerCase();
  let icon: string;
  let color: string;
  let label: string;

  if (lower === 'success' || lower === 'passed') {
    icon = '✓';
    color = '#4caf84';
    label = 'CI passed';
  } else if (lower === 'failure' || lower === 'failed' || lower === 'error') {
    icon = '✗';
    color = '#ff6b6b';
    label = 'CI failed';
  } else if (lower === 'pending' || lower === 'running' || lower === 'in_progress') {
    icon = '●';
    color = '#f0b429';
    label = 'CI running';
  } else {
    icon = '○';
    color = '#6b6b8e';
    label = status;
  }

  return (
    <span
      title={label}
      style={{
        color,
        fontSize: '13px',
        fontWeight: 700,
        flexShrink: 0,
      }}
      aria-label={label}
    >
      {icon}
    </span>
  );
}

function StateBadge({ state }: { state: PRState }): JSX.Element | null {
  if (!state) return null;

  const lower = state.toLowerCase();
  let background: string;
  let color: string;

  if (lower === 'open') {
    background = '#4caf8422';
    color = '#4caf84';
  } else if (lower === 'merged') {
    background = '#9b6bff22';
    color = '#9b6bff';
  } else if (lower === 'closed') {
    background = '#ff6b6b22';
    color = '#ff6b6b';
  } else {
    background = '#6b6b8e22';
    color = '#6b6b8e';
  }

  return (
    <span
      style={{
        fontSize: '10px',
        fontWeight: 700,
        padding: '2px 6px',
        borderRadius: '8px',
        background,
        color,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        flexShrink: 0,
      }}
    >
      {state}
    </span>
  );
}

function AuthorAvatar({ author }: { author: string | null }): JSX.Element {
  const initials = author
    ? author
        .split(/[\s\-_]/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('')
    : '?';

  // Deterministic color from author name
  const colors = ['#7b96ff', '#4caf84', '#f0b429', '#ff6b6b', '#9b6bff', '#36b0e0'];
  const idx = author
    ? Array.from(author).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % colors.length
    : 0;
  const bg = colors[idx];

  return (
    <div
      title={author ?? 'Unknown'}
      style={{
        width: 24,
        height: 24,
        borderRadius: '50%',
        background: bg + '33',
        border: `1px solid ${bg}66`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '10px',
        fontWeight: 700,
        color: bg,
        flexShrink: 0,
      }}
    >
      {initials || '?'}
    </div>
  );
}

export function PRCard({ pull }: PRCardProps): JSX.Element {
  const lastActivity = pull.last_comment_at ?? pull.last_review_at ?? pull.fetched_at;
  const repoLabel = pull.pr_number ? `${pull.repo} #${pull.pr_number}` : pull.repo;

  return (
    <div style={styles.card}>
      <div style={styles.topRow}>
        <AuthorAvatar author={pull.author} />
        <div style={styles.titleGroup}>
          {pull.url ? (
            <a
              href={pull.url}
              target="_blank"
              rel="noopener noreferrer"
              style={styles.title}
              title={pull.title ?? undefined}
            >
              {pull.title ?? '(no title)'}
            </a>
          ) : (
            <span style={styles.title}>{pull.title ?? '(no title)'}</span>
          )}
        </div>
        <CIStatusBadge status={pull.ci_status} />
      </div>

      <div style={styles.bottomRow}>
        <span style={styles.repo}>{repoLabel}</span>
        <div style={styles.badges}>
          <StateBadge state={pull.state} />
          {lastActivity && (
            <span style={styles.time}>{timeAgo(lastActivity)}</span>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#16213e',
    border: '1px solid #2a2a4a',
    borderRadius: '6px',
    padding: '10px 12px',
    marginBottom: '8px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    transition: 'border-color 0.15s',
  },
  topRow: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
  },
  titleGroup: {
    flex: 1,
    overflow: 'hidden',
    minWidth: 0,
  },
  title: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#d0d0f0',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
    lineHeight: 1.4,
  },
  bottomRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
  },
  repo: {
    fontSize: '11px',
    color: '#5a5a8e',
    fontFamily: 'monospace',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  badges: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
  },
  time: {
    fontSize: '11px',
    color: '#6b6b8e',
  },
};
