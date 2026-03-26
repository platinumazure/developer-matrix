import React, { useState } from 'react';
import type { WidgetProps } from '../../app/ModuleRegistry';
import { WidgetFrame } from '../../shared/WidgetFrame';
import { usePullRequests } from './hooks/usePullRequests';
import { PRCard } from './components/PRCard';
import { timeAgo } from '../../shared/types';

export function GitHubPRWidget({ moduleInfo }: WidgetProps): JSX.Element {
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
        <span style={{ fontSize: '11px', color: '#5a5a8e' }}>
          {timeAgo(lastUpdated.toISOString())}
        </span>
      )}
      <button
        style={{
          ...styles.refreshButton,
          opacity: polling ? 0.6 : 1,
        }}
        onClick={() => void handleRefresh()}
        disabled={polling}
        title="Refresh pull requests"
      >
        <span
          style={{
            display: 'inline-block',
            animation: polling ? 'spin 0.8s linear infinite' : 'none',
          }}
        >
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
        <div style={styles.centered}>
          <div style={styles.spinner} />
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
  return (
    <div style={styles.empty}>
      <span style={styles.emptyIcon}>🔀</span>
      <span style={styles.emptyText}>No open pull requests</span>
      <span style={styles.emptyHint}>
        Configure a GitHub token in settings to track PRs, or there are no open PRs right now.
      </span>
    </div>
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
  refreshButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '4px 10px',
    background: '#1e2a4e',
    border: '1px solid #3a3a6a',
    borderRadius: '5px',
    color: '#a0a0c0',
    fontSize: '12px',
    cursor: 'pointer',
    transition: 'opacity 0.15s, background 0.15s',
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
    maxWidth: 260,
    lineHeight: 1.5,
  },
};
