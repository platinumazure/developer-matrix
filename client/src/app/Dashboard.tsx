import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactGridLayout, { type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import type { ModuleInfo } from '../shared/types';
import { getWidgetComponent } from './ModuleRegistry';
import { SettingsPanel } from './SettingsPanel';

const COLS = 12;
const ROW_HEIGHT = 80;
const DEBOUNCE_MS = 800;

function buildDefaultLayout(modules: ModuleInfo[]): Layout[] {
  let x = 0;
  let y = 0;
  return modules.map((mod) => {
    const w = Math.min(mod.widget.defaultWidth, COLS);
    const h = mod.widget.defaultHeight;
    if (x + w > COLS) {
      x = 0;
      y += h;
    }
    const item: Layout = { i: mod.name, x, y, w, h };
    if (mod.widget.minWidth != null) item.minW = mod.widget.minWidth;
    if (mod.widget.minHeight != null) item.minH = mod.widget.minHeight;
    if (mod.widget.maxWidth != null) item.maxW = mod.widget.maxWidth;
    if (mod.widget.maxHeight != null) item.maxH = mod.widget.maxHeight;
    x += w;
    return item;
  });
}

export function Dashboard(): JSX.Element {
  const [allModules, setAllModules] = useState<ModuleInfo[]>([]);
  const [layout, setLayout] = useState<Layout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(window.innerWidth - 32);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const enabledModules = allModules.filter((m) => m.enabled);

  // Track container width for responsive grid
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const loadModules = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      setError(null);

      const [modRes, layoutRes] = await Promise.all([
        fetch('/api/modules'),
        fetch('/api/dashboard/layout'),
      ]);

      if (!modRes.ok) {
        throw new Error(`Failed to load modules: ${modRes.status} ${modRes.statusText}`);
      }

      const modData = (await modRes.json()) as ModuleInfo[];
      const enabledMods = modData.filter((m) => m.enabled);

      let savedLayout: Layout[] | null = null;
      if (layoutRes.ok) {
        try {
          const raw = (await layoutRes.json()) as Layout[] | null;
          if (Array.isArray(raw) && raw.length > 0) {
            savedLayout = raw;
          }
        } catch {
          savedLayout = null;
        }
      }

      setAllModules(modData);
      if (savedLayout) {
        const savedIds = new Set(savedLayout.map((l) => l.i));
        const newMods = enabledMods.filter((m) => !savedIds.has(m.name));
        const newItems = buildDefaultLayout(newMods).map((item) => ({
          ...item,
          y: item.y + Math.max(...savedLayout!.map((l) => l.y + l.h), 0),
        }));
        setLayout([...savedLayout, ...newItems]);
      } else {
        setLayout(buildDefaultLayout(enabledMods));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the server. Is the backend running?'
      );
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModules(true);
  }, [loadModules]);

  const handleLayoutChange = useCallback((newLayout: Layout[]) => {
    setLayout(newLayout);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      void fetch('/api/dashboard/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLayout),
      });
    }, DEBOUNCE_MS);
  }, []);

  if (loading) {
    return (
      <div style={styles.centered}>
        <div style={styles.spinner} />
        <span style={{ marginTop: 16, color: '#a0a0c0' }}>Loading modules…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.centered}>
        <div style={styles.errorBox}>
          <span style={{ fontSize: 24, marginBottom: 8 }}>⚠</span>
          <span style={{ color: '#ff6b6b', fontWeight: 600 }}>Connection Error</span>
          <span style={{ color: '#a0a0c0', marginTop: 6, textAlign: 'center' }}>{error}</span>
          <button
            style={styles.retryButton}
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const gridContent = enabledModules.length === 0 ? (
    <div style={{ ...styles.centered, flex: 1, height: 'auto' }}>
      <span style={{ color: '#6b6b8e' }}>No modules enabled.</span>
      <span style={{ color: '#444466', fontSize: 12, marginTop: 8 }}>Open Settings to enable modules.</span>
    </div>
  ) : (
    <div style={styles.gridWrapper}>
      <ReactGridLayout
        layout={layout}
        cols={COLS}
        rowHeight={ROW_HEIGHT}
        width={containerWidth - 32}
        onLayoutChange={handleLayoutChange}
        draggableHandle=".widget-drag-handle"
        margin={[12, 12]}
        containerPadding={[0, 0]}
        isResizable
        isDraggable
      >
        {enabledModules.map((mod) => {
          const WidgetComponent = getWidgetComponent(mod.name);
          const layoutItem = layout.find((l) => l.i === mod.name);
          const w = layoutItem?.w ?? mod.widget.defaultWidth;
          const h = layoutItem?.h ?? mod.widget.defaultHeight;

          return (
            <div key={mod.name} className="rgl-item">
              {WidgetComponent ? (
                <WidgetComponent
                  moduleInfo={mod}
                  width={w * (containerWidth / COLS)}
                  height={h * ROW_HEIGHT}
                />
              ) : (
                <div style={styles.unknownWidget}>
                  <span style={{ color: '#6b6b8e' }}>Unknown module: {mod.name}</span>
                </div>
              )}
            </div>
          );
        })}
      </ReactGridLayout>
    </div>
  );

  return (
    <div ref={containerRef} style={styles.dashboardContainer}>
      <div style={styles.header}>
        <div style={styles.headerTitleGroup}>
          <span style={styles.headerTitle}>Developer Matrix</span>
          <span style={styles.headerSubtitle}>Your Unified Developer Command Center</span>
        </div>
        <button
          onClick={() => setSettingsOpen(true)}
          style={styles.settingsButton}
          title="Module settings"
        >
          ⚙ Settings
        </button>
      </div>
      {gridContent}
      <SettingsPanel
        open={settingsOpen}
        modules={allModules}
        onClose={() => setSettingsOpen(false)}
        onModulesChanged={() => void loadModules(false)}
      />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  dashboardContainer: {
    minHeight: '100vh',
    background: '#0f0f1a',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    padding: '12px 24px',
    background: '#0d0d1a',
    borderBottom: '1px solid #1e1e3a',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
  },
  settingsButton: {
    background: 'none',
    border: '1px solid #2a2a5a',
    borderRadius: 6,
    color: '#6666aa',
    fontSize: 13,
    padding: '5px 12px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    letterSpacing: '0.03em',
  },
  headerTitleGroup: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerSubtitle: {
    fontSize: '13px',
    color: '#6b6b9e',
    letterSpacing: '0.03em',
  },
  headerTitle: {
    fontWeight: 700,
    fontSize: '16px',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: '#7b96ff',
  },
  gridWrapper: {
    flex: 1,
    padding: '16px',
    overflowY: 'auto',
  },
  centered: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    background: '#0f0f1a',
  },
  errorBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    padding: '32px',
    background: '#1e1e2e',
    borderRadius: '12px',
    border: '1px solid #3a2a2a',
    maxWidth: 400,
  },
  retryButton: {
    marginTop: 12,
    padding: '8px 24px',
    background: '#3a3a6a',
    color: '#e0e0f0',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
  },
  spinner: {
    width: 32,
    height: 32,
    border: '3px solid #2a2a4a',
    borderTopColor: '#7b96ff',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  unknownWidget: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
};
