import React from 'react';
import { useTheme } from '../app/ThemeContext';

interface WidgetFrameProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  headerActions?: React.ReactNode;
}

export function WidgetFrame({ title, children, className, headerActions }: WidgetFrameProps): JSX.Element {
  const { theme } = useTheme();

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: theme.bgWidget,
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
          background: theme.bgCard,
          borderBottom: `1px solid ${theme.borderStd}`,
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
            color: theme.textMuted,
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
