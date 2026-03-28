import React, { useEffect, useRef, useState } from 'react';
import type { InputRequest } from '../../../shared/types';
import { useTheme } from '../../../app/ThemeContext';

interface InputPromptProps {
  request: InputRequest;
  onRespond(commandId: string, response: string): void;
  embedded?: boolean;
}

export function InputPrompt({ request, onRespond, embedded }: InputPromptProps): JSX.Element {
  const { theme } = useTheme();
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // For permission requests, parse the context JSON to extract description + command.
  let permContext: { description?: string; command?: string } | null = null;
  if (request.type === 'permission-request' && request.context) {
    try {
      const parsed = JSON.parse(request.context) as unknown;
      if (parsed && typeof parsed === 'object') {
        permContext = parsed as { description?: string; command?: string };
      }
    } catch {
      // not JSON — fall back to raw display below
    }
  }

  // Auto-focus when the prompt appears
  useEffect(() => {
    textareaRef.current?.focus();
  }, [request.commandId]);

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      onRespond(request.commandId, trimmed);
      setValue('');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div style={embedded ? {
      borderLeft: `3px solid ${theme.accentAmber}`,
      paddingLeft: '10px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
    } : {
      background: theme.bgCard,
      border: `1px solid ${theme.accentAmber}44`,
      borderLeft: `3px solid ${theme.accentAmber}`,
      borderRadius: '6px',
      padding: '12px',
      marginBottom: '8px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: theme.accentAmber + '33',
          color: theme.accentAmber,
          fontSize: '11px',
          fontWeight: 700,
          flexShrink: 0,
        }}>?</span>
        <span style={{ fontSize: '12px', fontWeight: 700, color: theme.accentAmber, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {request.type === 'permission-request'
            ? `Permission Request${request.toolName ? ` (${request.toolName})` : ''}`
            : 'Input Requested'}
        </span>
      </div>

      {request.type !== 'permission-request' && (
        <div style={{ fontSize: '13px', color: theme.textSecondary, lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {request.prompt}
        </div>
      )}

      {request.type === 'permission-request' && permContext ? (
        <>
          {permContext.description && (
            <div style={{ fontSize: '13px', color: theme.textSecondary, lineHeight: 1.5 }}>
              {permContext.description}
            </div>
          )}
          {permContext.command && (
            <pre style={{
              fontSize: '12px',
              color: theme.textPrimary,
              background: theme.bgCodeBlock,
              borderRadius: '4px',
              padding: '8px 10px',
              overflow: 'auto',
              maxHeight: 140,
              fontFamily: 'monospace',
              margin: 0,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}>{permContext.command}</pre>
          )}
        </>
      ) : request.context && (
        <pre style={{
          fontSize: '11px',
          color: theme.textSubdued,
          background: theme.bgCodeBlock,
          borderRadius: '4px',
          padding: '8px',
          overflow: 'auto',
          maxHeight: 120,
          fontFamily: 'monospace',
          margin: 0,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}>{request.context}</pre>
      )}

      {request.type === 'permission-request' ? (
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['allow', 'deny'] as const).map((decision) => (
            <button
              key={decision}
              style={{
                flex: 1,
                padding: '7px 0',
                background: decision === 'allow' ? theme.accentGreenBtn : theme.accentRedBtn,
                color: '#fff',
                border: 'none',
                borderRadius: '5px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: sending ? 'not-allowed' : 'pointer',
                opacity: sending ? 0.5 : 1,
              }}
              onClick={() => { setSending(true); onRespond(request.commandId, decision); }}
              disabled={sending}
            >
              {decision === 'allow' ? 'Allow' : 'Deny'}
            </button>
          ))}
        </div>
      ) : (
        <>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your response… (Ctrl+Enter to send)"
            style={{
              width: '100%',
              background: theme.bgInput,
              border: `1px solid ${theme.borderStd}`,
              borderRadius: '4px',
              color: theme.textPrimary,
              fontFamily: 'system-ui, sans-serif',
              fontSize: '13px',
              padding: '8px',
              resize: 'vertical',
              outline: 'none',
              lineHeight: 1.5,
            }}
            rows={3}
            disabled={sending}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', color: theme.textHint }}>Ctrl+Enter to send</span>
            <button
              style={{
                padding: '6px 16px',
                background: theme.accentAmber,
                color: theme.bgPage,
                border: 'none',
                borderRadius: '5px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'opacity 0.15s',
                opacity: sending || !value.trim() ? 0.5 : 1,
              }}
              onClick={() => void handleSend()}
              disabled={sending || !value.trim()}
            >
              {sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
