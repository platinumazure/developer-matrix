import React, { useEffect, useRef, useState } from 'react';
import type { InputRequest } from '../../../shared/types';

interface InputPromptProps {
  request: InputRequest;
  onRespond(commandId: string, response: string): void;
}

export function InputPrompt({ request, onRespond }: InputPromptProps): JSX.Element {
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
    <div style={styles.container}>
      <div style={styles.promptHeader}>
        <span style={styles.promptIcon}>?</span>
        <span style={styles.promptLabel}>Input Requested</span>
      </div>

      <div style={styles.promptText}>{request.prompt}</div>

      {request.context && (
        <pre style={styles.context}>{request.context}</pre>
      )}

      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type your response… (Ctrl+Enter to send)"
        style={styles.textarea}
        rows={3}
        disabled={sending}
      />

      <div style={styles.actions}>
        <span style={styles.hint}>Ctrl+Enter to send</span>
        <button
          style={{
            ...styles.sendButton,
            opacity: sending || !value.trim() ? 0.5 : 1,
          }}
          onClick={() => void handleSend()}
          disabled={sending || !value.trim()}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    background: '#1a1a2e',
    border: '1px solid #f0b42944',
    borderLeft: '3px solid #f0b429',
    borderRadius: '6px',
    padding: '12px',
    marginBottom: '8px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  promptHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  promptIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 18,
    height: 18,
    borderRadius: '50%',
    background: '#f0b42933',
    color: '#f0b429',
    fontSize: '11px',
    fontWeight: 700,
    flexShrink: 0,
  },
  promptLabel: {
    fontSize: '12px',
    fontWeight: 700,
    color: '#f0b429',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  promptText: {
    fontSize: '13px',
    color: '#d0d0e8',
    lineHeight: 1.5,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
  context: {
    fontSize: '11px',
    color: '#8888aa',
    background: '#0f0f1a',
    borderRadius: '4px',
    padding: '8px',
    overflow: 'auto',
    maxHeight: 120,
    fontFamily: 'monospace',
    margin: 0,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
  },
  textarea: {
    width: '100%',
    background: '#0f0f1a',
    border: '1px solid #2a2a4a',
    borderRadius: '4px',
    color: '#e0e0f0',
    fontFamily: 'system-ui, sans-serif',
    fontSize: '13px',
    padding: '8px',
    resize: 'vertical',
    outline: 'none',
    lineHeight: 1.5,
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hint: {
    fontSize: '11px',
    color: '#4a4a6e',
  },
  sendButton: {
    padding: '6px 16px',
    background: '#f0b429',
    color: '#0f0f1a',
    border: 'none',
    borderRadius: '5px',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
};
