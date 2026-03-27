import React, { useCallback } from 'react';
import type { WidgetProps } from '../../app/ModuleRegistry';
import { WidgetFrame } from '../../shared/WidgetFrame';
import { useAgentSessions } from './hooks/useAgentSessions';
import { SessionCard } from './components/SessionCard';
import { InputPrompt } from './components/InputPrompt';
import { deleteSession } from './api';
import { useTheme } from '../../app/ThemeContext';

export function AgentTrackerWidget({ moduleInfo }: WidgetProps): JSX.Element {
  const { theme } = useTheme();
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
        color: theme.textSubdued,
        background: theme.bgCard,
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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '80px' }}>
          <div style={{
            width: 24,
            height: 24,
            border: `2px solid ${theme.spinnerTrack}`,
            borderTopColor: theme.accentBlue,
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }} />
        </div>
      ) : sessions.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', gap: '6px', textAlign: 'center' }}>
          <span style={{ fontSize: '28px', marginBottom: '4px', opacity: 0.5 }}>🤖</span>
          <span style={{ color: theme.textMuted, fontSize: '13px', fontWeight: 500 }}>No active agent sessions</span>
          <span style={{ color: theme.textSubdued, fontSize: '11px', maxWidth: 240, lineHeight: 1.5 }}>
            Sessions will appear here when Claude Code agents are running
          </span>
        </div>
      ) : (
        <div>
          {sessions.map((session) => {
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
