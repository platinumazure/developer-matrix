import React from 'react';
import type { AgentSession, InputRequest } from '../../../shared/types';
import { timeAgo } from '../../../shared/types';
import { useTheme } from '../../../app/ThemeContext';
import { InputPrompt } from './InputPrompt';

interface SessionCardProps {
  session: AgentSession;
  onDelete(id: string): void;
  pendingRequests: InputRequest[];
  onRespond(commandId: string, response: string): void;
}

export function SessionCard({ session, onDelete, pendingRequests, onRespond }: SessionCardProps): JSX.Element {
  const hasPendingInput = pendingRequests.length > 0;
  const { theme } = useTheme();

  const STATUS_COLORS: Record<AgentSession['status'], string> = {
    active: theme.accentGreen,
    waiting: theme.accentAmber,
    stopped: theme.textSubdued,
  };

  const STATUS_LABELS: Record<AgentSession['status'], string> = {
    active: 'Active',
    waiting: 'Waiting',
    stopped: 'Stopped',
  };

  const statusColor = STATUS_COLORS[session.status] ?? theme.textSubdued;
  const displayName = session.display_name ?? session.agent_app;
  const lastActivity = session.last_activity_at ?? session.started_at;

  return (
    <div style={{
      background: theme.bgCard,
      border: `1px solid ${theme.borderStd}`,
      borderRadius: '6px',
      padding: '10px 12px',
      marginBottom: '8px',
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
          {hasPendingInput && (
            <span style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: theme.accentAmber,
              flexShrink: 0,
              animation: 'pulse 1.5s ease-in-out infinite',
              boxShadow: `0 0 0 0 ${theme.accentAmber}80`,
            }} />
          )}
          <span style={{ fontWeight: 600, fontSize: '13px', color: theme.textPrimary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {displayName}
          </span>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '2px 8px',
            borderRadius: '10px',
            fontSize: '11px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            background: statusColor + '22',
            color: statusColor,
          }}>
            <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: statusColor, marginRight: 5 }} />
            {STATUS_LABELS[session.status]}
          </span>
        </div>
        <button
          style={{
            background: 'none',
            border: 'none',
            color: theme.textSubdued,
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
            cursor: 'pointer',
          }}
          onClick={() => onDelete(session.id)}
          title="Remove session"
          aria-label="Remove session"
        >
          ×
        </button>
      </div>

      {session.cwd && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={{ fontSize: '11px', flexShrink: 0 }}>📁</span>
          <span style={{ fontSize: '11px', color: theme.textSubdued, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {truncatePath(session.cwd)}
          </span>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '11px', color: theme.textFaint, fontFamily: 'monospace' }}>{session.agent_app}{session.agent_name ? ` / ${session.agent_name}` : ''}</span>
        <span style={{ fontSize: '11px', color: theme.textSubdued }}>{timeAgo(lastActivity)}</span>
      </div>

      {session.last_error && (
        <div style={{ background: theme.accentRed + '18', borderRadius: '4px', padding: '4px 8px' }}>
          <span style={{ fontSize: '11px', color: theme.accentRed, fontFamily: 'monospace' }}>
            Error: {truncate(session.last_error, 80)}
          </span>
        </div>
      )}

      {pendingRequests.map((req) => (
        <React.Fragment key={req.commandId}>
          <div style={{ borderTop: `1px solid ${theme.borderSubtle}`, margin: '2px -12px 0' }} />
          <InputPrompt request={req} onRespond={onRespond} embedded />
        </React.Fragment>
      ))}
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
