import React from 'react';
import type { AgentSession } from '../../../shared/types';
import { timeAgo } from '../../../shared/types';

interface SessionCardProps {
  session: AgentSession;
  onDelete(id: string): void;
  hasPendingInput: boolean;
}

const STATUS_COLORS: Record<AgentSession['status'], string> = {
  active: '#4caf84',
  waiting: '#f0b429',
  stopped: '#6b6b8e',
};

const STATUS_LABELS: Record<AgentSession['status'], string> = {
  active: 'Active',
  waiting: 'Waiting',
  stopped: 'Stopped',
};

export function SessionCard({ session, onDelete, hasPendingInput }: SessionCardProps): JSX.Element {
  const statusColor = STATUS_COLORS[session.status] ?? '#6b6b8e';
  const displayName = session.display_name ?? session.agent_type;
  const lastActivity = session.last_activity_at ?? session.started_at;

  return (
    <div style={styles.card}>
      <div style={styles.topRow}>
        <div style={styles.nameGroup}>
          {hasPendingInput && <span style={styles.pulseIndicator} />}
          <span style={styles.name}>{displayName}</span>
          <span style={{ ...styles.badge, background: statusColor + '22', color: statusColor }}>
            <span
              style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: statusColor,
                marginRight: 5,
              }}
            />
            {STATUS_LABELS[session.status]}
          </span>
        </div>
        <button
          style={styles.deleteButton}
          onClick={() => onDelete(session.id)}
          title="Remove session"
          aria-label="Remove session"
        >
          ×
        </button>
      </div>

      {session.cwd && (
        <div style={styles.cwd} title={session.cwd}>
          <span style={styles.cwdIcon}>📁</span>
          <span style={styles.cwdText}>{truncatePath(session.cwd)}</span>
        </div>
      )}

      <div style={styles.bottomRow}>
        <span style={styles.agentType}>{session.agent_type}</span>
        <span style={styles.time}>{timeAgo(lastActivity)}</span>
      </div>

      {session.last_error && (
        <div style={styles.errorLine} title={session.last_error}>
          <span style={styles.errorText}>Error: {truncate(session.last_error, 80)}</span>
        </div>
      )}
    </div>
  );
}

function truncatePath(path: string): string {
  if (path.length <= 40) return path;
  const parts = path.replace(/\\/g, '/').split('/');
  if (parts.length > 3) {
    return '…/' + parts.slice(-2).join('/');
  }
  return path.slice(0, 10) + '…' + path.slice(-28);
}

function truncate(str: string, max: number): string {
  return str.length <= max ? str : str.slice(0, max) + '…';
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
    gap: '6px',
  },
  topRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
  },
  nameGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    overflow: 'hidden',
  },
  name: {
    fontWeight: 600,
    fontSize: '13px',
    color: '#e0e0f0',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '2px 8px',
    borderRadius: '10px',
    fontSize: '11px',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  deleteButton: {
    background: 'none',
    border: 'none',
    color: '#6b6b8e',
    fontSize: '18px',
    lineHeight: 1,
    padding: '0 2px',
    borderRadius: '4px',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 22,
    height: 22,
    transition: 'color 0.15s, background 0.15s',
  },
  cwd: {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
  },
  cwdIcon: {
    fontSize: '11px',
    flexShrink: 0,
  },
  cwdText: {
    fontSize: '11px',
    color: '#8888aa',
    fontFamily: 'monospace',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  bottomRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  agentType: {
    fontSize: '11px',
    color: '#5a5a8e',
    fontFamily: 'monospace',
  },
  time: {
    fontSize: '11px',
    color: '#6b6b8e',
  },
  errorLine: {
    background: '#2a1a1a',
    borderRadius: '4px',
    padding: '4px 8px',
  },
  errorText: {
    fontSize: '11px',
    color: '#ff6b6b',
    fontFamily: 'monospace',
  },
  pulseIndicator: {
    display: 'inline-block',
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: '#f0b429',
    flexShrink: 0,
    animation: 'pulse 1.5s ease-in-out infinite',
    boxShadow: '0 0 0 0 rgba(240, 180, 41, 0.5)',
  },
};
