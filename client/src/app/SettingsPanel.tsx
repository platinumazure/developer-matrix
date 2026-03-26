import { useEffect, useRef, useState } from 'react';
import type { ModuleInfo } from '../shared/types';
import { useModuleConfig } from './useModuleConfig';

interface Props {
  open: boolean;
  modules: ModuleInfo[];
  onClose: () => void;
  onModulesChanged: () => void;
}

interface SchemaField {
  type: 'string' | 'number' | 'array';
  title?: string;
  secret?: boolean;
  default?: unknown;
  items?: unknown;
}

function ConfigForm({
  module,
  onSaved,
}: {
  module: ModuleInfo;
  onSaved: () => void;
}) {
  const { fetchConfig, saveConfig, setEnabled, loading, error } = useModuleConfig();
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  const schema = module.configSchema as Record<string, SchemaField>;
  const fields = Object.entries(schema);

  useEffect(() => {
    fetchConfig(module.name).then((existing) => {
      const initial: Record<string, string> = {};
      for (const [key, field] of fields) {
        const existing_val = existing[key];
        if (existing_val !== undefined) {
          if (Array.isArray(existing_val)) {
            initial[key] = (existing_val as string[]).join('\n');
          } else {
            initial[key] = String(existing_val);
          }
        } else if (field.default !== undefined) {
          initial[key] = String(field.default);
        } else {
          initial[key] = '';
        }
      }
      setValues(initial);
      setLoaded(true);
    });
  }, [module.name]);

  if (!loaded) {
    return <div style={{ padding: '8px 0', color: '#666', fontSize: 12 }}>Loading...</div>;
  }

  async function handleSaveAndEnable() {
    const body: Record<string, unknown> = {};
    for (const [key, field] of fields) {
      const raw = values[key] ?? '';
      if (raw === '***') continue; // unchanged secret
      if (field.type === 'number') {
        body[key] = raw === '' ? undefined : Number(raw);
      } else if (field.type === 'array') {
        body[key] = raw.split('\n').map((s) => s.trim()).filter(Boolean);
      } else {
        body[key] = raw;
      }
    }
    await saveConfig(module.name, body);
    if (!module.enabled) await setEnabled(module.name, true);
    onSaved();
  }

  return (
    <div style={{ marginTop: 8 }}>
      {fields.map(([key, field]) => (
        <div key={key} style={{ marginBottom: 10 }}>
          <label style={{ display: 'block', fontSize: 11, color: '#8888aa', marginBottom: 4 }}>
            {field.title ?? key}
          </label>
          {field.type === 'array' ? (
            <textarea
              rows={3}
              value={values[key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              placeholder="One item per line"
              style={inputStyle}
            />
          ) : (
            <input
              type={field.secret ? 'password' : field.type === 'number' ? 'number' : 'text'}
              value={values[key] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              placeholder={field.secret && values[key] === '***' ? '(unchanged)' : field.default !== undefined ? String(field.default) : ''}
              style={inputStyle}
            />
          )}
        </div>
      ))}
      {error[module.name] && (
        <div style={{ color: '#ff6b6b', fontSize: 12, marginBottom: 8 }}>{error[module.name]}</div>
      )}
      <button
        onClick={handleSaveAndEnable}
        disabled={loading[module.name]}
        style={primaryButtonStyle}
      >
        {loading[module.name] ? 'Saving...' : module.enabled ? 'Save' : 'Save & Enable'}
      </button>
    </div>
  );
}

function ModuleRow({
  module,
  onChanged,
}: {
  module: ModuleInfo;
  onChanged: () => void;
}) {
  const { setEnabled, loading } = useModuleConfig();
  const hasConfig = Object.keys(module.configSchema).length > 0;
  const showForm = hasConfig;

  async function toggle() {
    await setEnabled(module.name, !module.enabled);
    onChanged();
  }

  return (
    <div style={{ borderBottom: '1px solid #2a2a4a', padding: '14px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 14, color: '#c8c8e8', fontWeight: 500 }}>{module.displayName}</div>
          <div style={{ fontSize: 11, color: '#555577', marginTop: 2 }}>v{module.version}</div>
        </div>
        <button
          onClick={toggle}
          disabled={loading[module.name]}
          style={{
            ...toggleStyle,
            background: module.enabled ? '#3a5a3a' : '#2a2a4a',
            color: module.enabled ? '#6dde6d' : '#6666aa',
            borderColor: module.enabled ? '#4a8a4a' : '#3a3a6a',
          }}
        >
          {module.enabled ? 'ON' : 'OFF'}
        </button>
      </div>
      {showForm ? <ConfigForm module={module} onSaved={onChanged} /> : (
        <div style={{ fontSize: 11, color: '#444466', marginTop: 6 }}>(No configuration needed)</div>
      )}
    </div>
  );
}

export function SettingsPanel({ open, modules, onClose, onModulesChanged }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleMouseDown(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 99,
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        ref={panelRef}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width: 320,
          background: '#13131f',
          borderLeft: '1px solid #2a2a4a',
          zIndex: 100,
          transform: open ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.25s ease',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #2a2a4a', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#a0a0c0', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            Modules
          </span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#555577', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 4 }}>
            ✕
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px' }}>
          {modules.length === 0 ? (
            <div style={{ color: '#555577', fontSize: 13, padding: '20px 0' }}>No modules registered.</div>
          ) : (
            modules.map((mod) => (
              <ModuleRow key={mod.name} module={mod} onChanged={onModulesChanged} />
            ))
          )}
        </div>
      </div>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: '#0d0d1a',
  border: '1px solid #3a3a6a',
  borderRadius: 4,
  color: '#c8c8e8',
  fontSize: 13,
  padding: '6px 8px',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

const primaryButtonStyle: React.CSSProperties = {
  background: '#1e2a4e',
  border: '1px solid #3a4a8a',
  borderRadius: 4,
  color: '#7b96ff',
  fontSize: 12,
  padding: '6px 14px',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const toggleStyle: React.CSSProperties = {
  border: '1px solid',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 700,
  padding: '4px 10px',
  cursor: 'pointer',
  letterSpacing: '0.05em',
  fontFamily: 'inherit',
  minWidth: 44,
};
