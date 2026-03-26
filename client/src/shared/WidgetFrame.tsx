import React from 'react';

interface WidgetFrameProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  headerActions?: React.ReactNode;
}

export function WidgetFrame({ title, children, className, headerActions }: WidgetFrameProps): JSX.Element {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#1e1e2e',
        borderRadius: '8px',
        overflow: 'hidden',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div
        className="widget-drag-handle"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: '#16213e',
          borderBottom: '1px solid #2a2a4a',
          flexShrink: 0,
          minHeight: '42px',
        }}
      >
        <span
          style={{
            fontWeight: 600,
            fontSize: '13px',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: '#a0a0c0',
          }}
        >
          {title}
        </span>
        {headerActions && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {headerActions}
          </div>
        )}
      </div>
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '10px',
        }}
      >
        {children}
      </div>
    </div>
  );
}
