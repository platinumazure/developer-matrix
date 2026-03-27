import React, { useState } from 'react';
import type { WidgetProps } from '../../app/ModuleRegistry';
import { WidgetFrame } from '../../shared/WidgetFrame';
import { usePullRequests } from './hooks/usePullRequests';
import { PRCard } from './components/PRCard';
import { timeAgo } from '../../shared/types';
import { useTheme } from '../../app/ThemeContext';

export function GitHubPRWidget({ moduleInfo }: WidgetProps): JSX.Element {
  const { theme } = useTheme();
  const { pulls, loading, lastUpdated, triggerPoll } = usePullRequests();
  const [polling, setPolling] = useState(false);

  const handleRefresh = async () => {
    if (polling) return;
    setPolling(true);
    try {
      await triggerPoll();
    } catch (err) {
      console.error('Poll failed:', err);
    } finally {
      setPolling(false);
    }
  };

  const headerActions = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      {lastUpdated && (
        <span style={{ fontSize: '11px', color: theme.textFaint }}>
          {timeAgo(lastUpdated.toISOString())}
        </span>
      )}
      <button
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '4px 10px',
          background: theme.bgCard,
          border: `1px solid ${theme.borderInput}`,
          borderRadius: '5px',
          color: theme.textMuted,
          fontSize: '12px',
          cursor: 'pointer',
          transition: 'opacity 0.15s, background 0.15s',
          opacity: polling ? 0.6 : 1,
        }}
        onClick={() => void handleRefresh()}
        disabled={polling}
        title="Refresh pull requests"
      >
        <span style={{ display: 'inline-block', animation: polling ? 'spin 0.8s linear infinite' : 'none' }}>
          ↻
        </span>
        {polling ? 'Refreshing' : 'Refresh'}
      </button>
    </div>
  );

  return (
    <WidgetFrame
      title={moduleInfo.displayName ?? 'GitHub PRs'}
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
      ) : pulls.length === 0 ? (
        <EmptyState />
      ) : (
        <div>
          {pulls.map((pull) => (
            <PRCard key={pull.id} pull={pull} />
          ))}
        </div>
      )}
    </WidgetFrame>
  );
}

function EmptyState(): JSX.Element {
  const { theme } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', gap: '6px', textAlign: 'center' }}>
      <span style={{ fontSize: '28px', marginBottom: '4px', opacity: 0.5 }}>🔀</span>
      <span style={{ color: theme.textMuted, fontSize: '13px', fontWeight: 500 }}>No open pull requests</span>
      <span style={{ color: theme.textSubdued, fontSize: '11px', maxWidth: 260, lineHeight: 1.5 }}>
        Configure a GitHub token in settings to track PRs, or there are no open PRs right now.
      </span>
    </div>
  );
}
