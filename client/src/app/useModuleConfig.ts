import { useState, useCallback } from 'react';

export function useModuleConfig() {
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<Record<string, string>>({});

  const fetchConfig = useCallback(async (moduleName: string): Promise<Record<string, unknown>> => {
    const res = await fetch(`/api/modules/${moduleName}/config`);
    if (!res.ok) throw new Error(`Failed to fetch config for ${moduleName}`);
    return res.json();
  }, []);

  const saveConfig = useCallback(async (moduleName: string, values: Record<string, unknown>): Promise<void> => {
    setLoading((prev) => ({ ...prev, [moduleName]: true }));
    setError((prev) => ({ ...prev, [moduleName]: '' }));
    try {
      // Omit placeholder values for unchanged secrets
      const body: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(values)) {
        if (v !== '***') body[k] = v;
      }
      const res = await fetch(`/api/modules/${moduleName}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Failed to save config');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError((prev) => ({ ...prev, [moduleName]: msg }));
      throw err;
    } finally {
      setLoading((prev) => ({ ...prev, [moduleName]: false }));
    }
  }, []);

  const setEnabled = useCallback(async (moduleName: string, enabled: boolean): Promise<void> => {
    setLoading((prev) => ({ ...prev, [moduleName]: true }));
    setError((prev) => ({ ...prev, [moduleName]: '' }));
    try {
      const res = await fetch(`/api/modules/${moduleName}/enabled`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error('Failed to update enabled state');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError((prev) => ({ ...prev, [moduleName]: msg }));
      throw err;
    } finally {
      setLoading((prev) => ({ ...prev, [moduleName]: false }));
    }
  }, []);

  return { fetchConfig, saveConfig, setEnabled, loading, error };
}
