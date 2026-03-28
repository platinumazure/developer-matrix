import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentSession, InputRequest } from '../../../shared/types';
import { useSSE } from '../../../app/SSEProvider';
import { getSessions, respondToCommand, patchSession } from '../api';

interface UseAgentSessionsResult {
  sessions: AgentSession[];
  pendingRequests: Map<string, InputRequest>;
  respond: (commandId: string, response: string) => Promise<void>;
  loading: boolean;
}

export function useAgentSessions(): UseAgentSessionsResult {
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [pendingRequests, setPendingRequests] = useState<Map<string, InputRequest>>(new Map());
  const [loading, setLoading] = useState(true);
  const { subscribe } = useSSE();
  const isMounted = useRef(true);
  const pendingRequestsRef = useRef(pendingRequests);
  useEffect(() => { pendingRequestsRef.current = pendingRequests; }, [pendingRequests]);

  const fetchSessions = useCallback(async () => {
    try {
      const data = await getSessions();
      if (isMounted.current) setSessions(data);
    } catch {
      // silently ignore — will retry on next SSE event
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    isMounted.current = true;
    void fetchSessions();
    return () => {
      isMounted.current = false;
    };
  }, [fetchSessions]);

  // SSE: session-updated — update or insert the session in state
  useEffect(() => {
    return subscribe('agent-tracker', 'session-updated', (data) => {
      const updated = data as AgentSession;
      setSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === updated.id);
        if (idx === -1) return [...prev, updated];
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
    });
  }, [subscribe]);

  // SSE: session-deleted — remove the session from state
  useEffect(() => {
    return subscribe('agent-tracker', 'session-deleted', (data) => {
      const { id } = data as { id: string };
      setSessions((prev) => prev.filter((s) => s.id !== id));
    });
  }, [subscribe]);

  // SSE: input-requested — add to pendingRequests
  useEffect(() => {
    return subscribe('agent-tracker', 'input-requested', (data) => {
      const req = data as InputRequest;
      setPendingRequests((prev) => {
        const next = new Map(prev);
        next.set(req.commandId, req);
        return next;
      });
    });
  }, [subscribe]);

  // SSE: input-responded — remove from pendingRequests
  useEffect(() => {
    return subscribe('agent-tracker', 'input-responded', (data) => {
      const { commandId } = data as { commandId: string };
      setPendingRequests((prev) => {
        if (!prev.has(commandId)) return prev;
        const next = new Map(prev);
        next.delete(commandId);
        return next;
      });
    });
  }, [subscribe]);

  // SSE: input-cancelled — remove from pendingRequests (user responded in Claude Code directly)
  useEffect(() => {
    return subscribe('agent-tracker', 'input-cancelled', (data) => {
      const { commandId } = data as { commandId: string };
      setPendingRequests((prev) => {
        if (!prev.has(commandId)) return prev;
        const next = new Map(prev);
        next.delete(commandId);
        return next;
      });
    });
  }, [subscribe]);

  const respond = useCallback(
    async (commandId: string, response: string) => {
      const req = pendingRequestsRef.current.get(commandId);
      await respondToCommand(commandId, response);
      if (req?.sessionId) {
        await patchSession(req.sessionId, { status: 'active' }).catch(() => null);
      }
      setPendingRequests((prev) => {
        if (!prev.has(commandId)) return prev;
        const next = new Map(prev);
        next.delete(commandId);
        return next;
      });
    },
    []
  );

  return { sessions, pendingRequests, respond, loading };
}
