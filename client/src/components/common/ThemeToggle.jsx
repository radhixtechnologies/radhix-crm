import { useLanguage } from '../../utils/language';
import { useState, useEffect } from 'react';
import { FiSun, FiMoon, FiMonitor } from 'react-icons/fi';

function preference() {
  try {
    const value = localStorage.getItem('theme');
    if (['light', 'dark', 'system'].includes(value)) return value;
  } catch { /* Storage is optional */ }
  return 'system';
}

export default function ThemeToggle() {
  const { t } = useLanguage();
  const [mode, setMode] = useState(preference);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.classList.toggle('dark', resolved === 'dark');
      document.documentElement.style.colorScheme = resolved;
    };
    const sync = event => {
      if (!event.key || event.key === 'theme') setMode(preference());
    };
    const choose = event => {
      if (!['light', 'dark', 'system'].includes(event.detail)) return;
      setMode(event.detail);
      try { localStorage.setItem('theme', event.detail); } catch { /* Session only */ }
    };
    apply();
    media.addEventListener('change', apply);
    window.addEventListener('storage', sync);
    window.addEventListener('workspace-theme', choose);
    return () => {
      media.removeEventListener('change', apply);
      window.removeEventListener('storage', sync);
      window.removeEventListener('workspace-theme', choose);
    };
  }, [mode]);

  const Icon = mode === 'system' ? FiMonitor : mode === 'dark' ? FiMoon : FiSun;
  return (
    <label className="navbar-action-btn ws-theme" title={'Theme - ' + mode}>
      <Icon aria-hidden="true" />
      <select aria-label="Color theme" value={mode}
        onChange={event => window.dispatchEvent(new CustomEvent('workspace-theme', { detail: event.target.value }))}>
        <option value="system">{t('System')}</option>
        <option value="light">{t('Light')}</option>
        <option value="dark">{t('Dark')}</option>
      </select>
    </label>
  );
}
