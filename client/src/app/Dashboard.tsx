import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactGridLayout, { type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import type { ModuleInfo } from '../shared/types';
import { getWidgetComponent } from './ModuleRegistry';
import { SettingsPanel } from './SettingsPanel';
import { useTheme } from './ThemeContext';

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
  const { theme, themeMode, toggleTheme } = useTheme();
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
      if (isInitial) setError(null);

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
      if (isInitial) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the server. Is the backend running?'
        );
      }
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
      <div style={{ ...styles.centered, background: theme.bgPage }}>
        <div style={{
          width: 32,
          height: 32,
          border: `3px solid ${theme.spinnerTrack}`,
          borderTopColor: theme.accentBlue,
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <span style={{ marginTop: 16, color: theme.textMuted }}>Loading modules…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ ...styles.centered, background: theme.bgPage }}>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px',
          padding: '32px',
          background: theme.bgWidget,
          borderRadius: '12px',
          border: `1px solid ${theme.accentRed}44`,
          maxWidth: 400,
        }}>
          <span style={{ fontSize: 24, marginBottom: 8 }}>⚠</span>
          <span style={{ color: theme.accentRed, fontWeight: 600 }}>Connection Error</span>
          <span style={{ color: theme.textMuted, marginTop: 6, textAlign: 'center' }}>{error}</span>
          <button
            style={{
              marginTop: 12,
              padding: '8px 24px',
              background: theme.borderStd,
              color: theme.textPrimary,
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
            }}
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
      <span style={{ color: theme.textSubdued }}>No modules enabled.</span>
      <span style={{ color: theme.textHint, fontSize: 12, marginTop: 8 }}>Open Settings to enable modules.</span>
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
                  <span style={{ color: theme.textSubdued }}>Unknown module: {mod.name}</span>
                </div>
              )}
            </div>
          );
        })}
      </ReactGridLayout>
    </div>
  );

  return (
    <div ref={containerRef} style={{ ...styles.dashboardContainer, background: theme.bgPage }}>
      <div style={{ ...styles.header, background: theme.bgHeader, borderBottomColor: theme.borderSubtle }}>
        <div style={styles.headerTitleGroup}>
          <span style={{ ...styles.headerTitle, color: theme.accentBlue }}>Developer Matrix</span>
          <span style={{ ...styles.headerSubtitle, color: theme.textSubdued }}>Your Unified Developer Command Center</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={toggleTheme}
            style={{
              background: 'none',
              border: `1px solid ${theme.borderStd}`,
              borderRadius: 6,
              color: theme.textMuted,
              fontSize: 15,
              padding: '5px 10px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              lineHeight: 1,
            }}
            title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {themeMode === 'dark' ? '☀' : '☾'}
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            style={{
              background: 'none',
              border: `1px solid ${theme.borderStd}`,
              borderRadius: 6,
              color: theme.textSubdued,
              fontSize: 13,
              padding: '5px 12px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              letterSpacing: '0.03em',
            }}
            title="Module settings"
          >
            ⚙ Settings
          </button>
        </div>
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
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    padding: '12px 24px',
    borderBottom: '1px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
  },
  headerTitleGroup: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerSubtitle: {
    fontSize: '13px',
    letterSpacing: '0.03em',
  },
  headerTitle: {
    fontWeight: 700,
    fontSize: '16px',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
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
  },
  unknownWidget: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
};
