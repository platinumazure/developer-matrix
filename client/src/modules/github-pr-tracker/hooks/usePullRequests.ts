import { useCallback, useEffect, useRef, useState } from 'react';
import type { PullRequest } from '../../../shared/types';
import { useSSE } from '../../../app/SSEProvider';
import { getPulls, triggerPoll as apiTriggerPoll } from '../api';

interface UsePullRequestsResult {
  pulls: PullRequest[];
  loading: boolean;
  lastUpdated: Date | null;
  triggerPoll(): Promise<void>;
}

export function usePullRequests(): UsePullRequestsResult {
  const [pulls, setPulls] = useState<PullRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const { subscribe } = useSSE();
  const isMounted = useRef(true);

  const fetchPulls = useCallback(async () => {
    try {
      const data = await getPulls();
      if (isMounted.current) {
        setPulls(data);
        setLastUpdated(new Date());
      }
    } catch {
      // silently ignore; will retry on SSE
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    isMounted.current = true;
    void fetchPulls();
    return () => {
      isMounted.current = false;
    };
  }, [fetchPulls]);

  // Refetch when the server emits a pulls-updated event
  useEffect(() => {
    return subscribe('github-pr-tracker', 'pulls-updated', () => {
      void fetchPulls();
    });
  }, [subscribe, fetchPulls]);

  const triggerPoll = useCallback(async () => {
    await apiTriggerPoll();
    await fetchPulls();
  }, [fetchPulls]);

  return { pulls, loading, lastUpdated, triggerPoll };
}
