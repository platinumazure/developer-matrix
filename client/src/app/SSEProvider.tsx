import React, { createContext, useContext, useEffect, useRef } from 'react';
import type { SSEEvent } from '../shared/types';

type Handler = (data: unknown) => void;

interface SSEContextValue {
  /** Subscribe to events from a module. Use '*' for type to catch all events from that module. Returns an unsubscribe function. */
  subscribe(module: string, type: string | '*', handler: Handler): () => void;
}

const SSEContext = createContext<SSEContextValue | null>(null);

export { SSEContext };

export function SSEProvider({ children }: { children: React.ReactNode }): JSX.Element {
  // Map key: "module:type"  ->  Set of handlers
  const subscribers = useRef<Map<string, Set<Handler>>>(new Map());

  const subscribe = (module: string, type: string | '*', handler: Handler): (() => void) => {
    const key = `${module}:${type}`;
    if (!subscribers.current.has(key)) {
      subscribers.current.set(key, new Set());
    }
    subscribers.current.get(key)!.add(handler);
    return () => {
      subscribers.current.get(key)?.delete(handler);
    };
  };

  useEffect(() => {
    let es: EventSource | null = null;
    let closed = false;

    function connect() {
      if (closed) return;
      es = new EventSource('/api/events');

      es.onmessage = (event: MessageEvent) => {
        let parsed: SSEEvent;
        try {
          parsed = JSON.parse(event.data as string) as SSEEvent;
        } catch {
          return;
        }

        const { module, type, data } = parsed;

        // Notify exact-match subscribers
        const exactKey = `${module}:${type}`;
        subscribers.current.get(exactKey)?.forEach((h) => h(data));

        // Notify wildcard subscribers
        const wildcardKey = `${module}:*`;
        subscribers.current.get(wildcardKey)?.forEach((h) => h(data));
      };

      es.onerror = () => {
        es?.close();
        if (!closed) {
          // EventSource reconnects automatically, but we close and re-open
          // after a short delay to avoid tight reconnect loops on hard failures.
          setTimeout(connect, 3000);
        }
      };
    }

    connect();

    return () => {
      closed = true;
      es?.close();
    };
  }, []);

  return <SSEContext.Provider value={{ subscribe }}>{children}</SSEContext.Provider>;
}

export function useSSE(): SSEContextValue {
  const ctx = useContext(SSEContext);
  if (!ctx) {
    throw new Error('useSSE must be used inside <SSEProvider>');
  }
  return ctx;
}
