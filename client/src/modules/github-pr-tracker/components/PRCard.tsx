import React from 'react';
import type { PullRequest } from '../../../shared/types';
import { timeAgo } from '../../../shared/types';
import { useTheme } from '../../../app/ThemeContext';

interface PRCardProps {
  pull: PullRequest;
}

type CIStatus = string | null;
type PRState = string | null;

function CIStatusBadge({ status }: { status: CIStatus }): JSX.Element | null {
  const { theme } = useTheme();
  if (!status) return null;

  const lower = status.toLowerCase();
  let icon: string;
  let color: string;
  let label: string;

  if (lower === 'success' || lower === 'passed') {
    icon = '✓';
    color = theme.accentGreen;
    label = 'CI passed';
  } else if (lower === 'failure' || lower === 'failed' || lower === 'error') {
    icon = '✗';
    color = theme.accentRed;
    label = 'CI failed';
  } else if (lower === 'pending' || lower === 'running' || lower === 'in_progress') {
    icon = '●';
    color = theme.accentAmber;
    label = 'CI running';
  } else {
    icon = '○';
    color = theme.textSubdued;
    label = status;
  }

  return (
    <span
      title={label}
      style={{ color, fontSize: '13px', fontWeight: 700, flexShrink: 0 }}
      aria-label={label}
    >
      {icon}
    </span>
  );
}

function StateBadge({ state }: { state: PRState }): JSX.Element | null {
  const { theme } = useTheme();
  if (!state) return null;

  const lower = state.toLowerCase();
  let background: string;
  let color: string;

  if (lower === 'open') {
    background = theme.accentGreen + '22';
    color = theme.accentGreen;
  } else if (lower === 'merged') {
    background = theme.accentPurple + '22';
    color = theme.accentPurple;
  } else if (lower === 'closed') {
    background = theme.accentRed + '22';
    color = theme.accentRed;
  } else {
    background = theme.textSubdued + '22';
    color = theme.textSubdued;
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
  const { theme } = useTheme();
  const initials = author
    ? author
        .split(/[\s\-_]/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('')
    : '?';

  // Deterministic color from author name
  const colors = [theme.accentBlue, theme.accentGreen, theme.accentAmber, theme.accentRed, theme.accentPurple, theme.accentCyan];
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
  const { theme } = useTheme();
  const lastActivity = pull.last_comment_at ?? pull.last_review_at ?? pull.fetched_at;
  const repoLabel = pull.pr_number ? `${pull.repo} #${pull.pr_number}` : pull.repo;

  return (
    <div style={{
      background: theme.bgCard,
      border: `1px solid ${theme.borderStd}`,
      borderRadius: '6px',
      padding: '10px 12px',
      marginBottom: '8px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      transition: 'border-color 0.15s',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        <AuthorAvatar author={pull.author} />
        <div style={{ flex: 1, overflow: 'hidden', minWidth: 0 }}>
          {pull.url ? (
            <a
              href={pull.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: theme.textSecondary,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                lineHeight: 1.4,
              }}
              title={pull.title ?? undefined}
            >
              {pull.title ?? '(no title)'}
            </a>
          ) : (
            <span style={{ fontSize: '13px', fontWeight: 600, color: theme.textSecondary }}>
              {pull.title ?? '(no title)'}
            </span>
          )}
        </div>
        <CIStatusBadge status={pull.ci_status} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '11px', color: theme.textFaint, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {repoLabel}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <StateBadge state={pull.state} />
          {lastActivity && (
            <span style={{ fontSize: '11px', color: theme.textSubdued }}>{timeAgo(lastActivity)}</span>
          )}
        </div>
      </div>
    </div>
  );
}
