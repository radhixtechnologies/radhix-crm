import { useEffect, useState } from 'react';
import { FiX, FiCommand } from 'react-icons/fi';

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Open global search across Leads, Clients, Tasks & Invoices' },
  { keys: 'Ctrl + B', desc: 'Toggle secondary sidebar drawer' },
  { keys: '?', desc: 'Open / close this Keyboard Shortcuts guide' },
  { keys: 'Esc', desc: 'Close open dialogs, modals, or search palette' },
];

export default function KeyboardShortcutsModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
      if (e.key === 'Escape' && open) {
        setOpen(false);
        return;
      }
      if (!isEditing && e.key === '?') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="pro-modal-backdrop" onClick={() => setOpen(false)} style={{ zIndex: 100000 }}>
      <div className="pro-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="pro-modal-head">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiCommand /> Keyboard Shortcuts</h3>
          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)} aria-label="Close shortcuts"><FiX /></button>
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {SHORTCUTS.map((s) => (
            <div key={s.keys} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(148,163,184,0.2)' }}>
              <span style={{ fontSize: 13 }}>{s.desc}</span>
              <kbd style={{ padding: '4px 9px', borderRadius: 6, background: 'rgba(148,163,184,0.18)', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap' }}>{s.keys}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
