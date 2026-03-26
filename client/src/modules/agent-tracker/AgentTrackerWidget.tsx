import React, { useCallback } from 'react';
import type { WidgetProps } from '../../app/ModuleRegistry';
import { WidgetFrame } from '../../shared/WidgetFrame';
import { useAgentSessions } from './hooks/useAgentSessions';
import { SessionCard } from './components/SessionCard';
import { InputPrompt } from './components/InputPrompt';
import { deleteSession } from './api';

export function AgentTrackerWidget({ moduleInfo }: WidgetProps): JSX.Element {
  const { sessions, pendingRequests, respond, loading } = useAgentSessions();

  const handleDelete = useCallback(async (id: string) => {
    try {
      await deleteSession(id);
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  }, []);

  const sessionCount = sessions.length;

  const headerActions = (
    <span
      style={{
        fontSize: '11px',
        color: '#6b6b8e',
        background: '#1e1e3a',
        padding: '2px 8px',
        borderRadius: '10px',
      }}
    >
      {sessionCount} {sessionCount === 1 ? 'session' : 'sessions'}
    </span>
  );

  return (
    <WidgetFrame
      title={moduleInfo.displayName ?? 'Agent Tracker'}
      headerActions={headerActions}
    >
      {loading ? (
        <div style={styles.centered}>
          <div style={styles.spinner} />
        </div>
      ) : sessions.length === 0 ? (
        <div style={styles.empty}>
          <span style={styles.emptyIcon}>🤖</span>
          <span style={styles.emptyText}>No active agent sessions</span>
          <span style={styles.emptyHint}>
            Sessions will appear here when Claude Code agents are running
          </span>
        </div>
      ) : (
        <div>
          {sessions.map((session) => {
            // Find any pending input requests for this session
            const pendingForSession = Array.from(pendingRequests.values()).filter(
              (req) => req.sessionId === session.id
            );
            const hasPending = pendingForSession.length > 0;

            return (
              <div key={session.id}>
                <SessionCard
                  session={session}
                  onDelete={(id) => void handleDelete(id)}
                  hasPendingInput={hasPending}
                />
                {pendingForSession.map((req) => (
                  <InputPrompt
                    key={req.commandId}
                    request={req}
                    onRespond={(commandId, response) => void respond(commandId, response)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
    </WidgetFrame>
  );
}

const styles: Record<string, React.CSSProperties> = {
  centered: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '80px',
  },
  spinner: {
    width: 24,
    height: 24,
    border: '2px solid #2a2a4a',
    borderTopColor: '#7b96ff',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px 16px',
    gap: '6px',
    textAlign: 'center',
  },
  emptyIcon: {
    fontSize: '28px',
    marginBottom: '4px',
    opacity: 0.5,
  },
  emptyText: {
    color: '#a0a0c0',
    fontSize: '13px',
    fontWeight: 500,
  },
  emptyHint: {
    color: '#5a5a8e',
    fontSize: '11px',
    maxWidth: 240,
    lineHeight: 1.5,
  },
};
