import { useLanguage } from '../../utils/language';
import { createPortal } from 'react-dom';
import ShortcutShelf from './ShortcutShelf';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowUpRight, FiSearch, FiStar, FiX } from 'react-icons/fi';

function readPreferences(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return {
      pins: Array.isArray(saved?.pins) ? saved.pins : [],
      compact: saved?.compact === true,
      reduced: saved?.reduced === true,
    };
  } catch {
    return { pins: [], compact: false, reduced: false };
  }
}

export default function QuickAccess({ shortcutSlot, modules, accountId, closeSidebar }) {
  const { t } = useLanguage();
  const key = 'radhix:workspace:' + accountId;
  const [preferences, setPreferences] = useState(() => readPreferences(key));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(true);
  const dialog = useRef(null);
  const search = useRef(null);
  const { pins, compact, reduced } = preferences;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('compact-tables', compact);
    root.classList.toggle('reduce-motion', reduced);
    return () => root.classList.remove('compact-tables', 'reduce-motion');
  }, [compact, reduced]);

  useEffect(() => {
    const show = () => {
      setOpen(true);
      if (dialog.current && !dialog.current.open) {
        dialog.current.showModal();
      }
      search.current?.focus();
    };
    window.addEventListener('open-quick-access', show);
    return () => window.removeEventListener('open-quick-access', show);
  }, []);

  const update = (changes) => {
    const next = { ...preferences, ...changes };
    setPreferences(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  // Only resolve bookmarks against the currently available navigation.
  const pages = new Map();
  for (const group of open || shortcutSlot ? modules : []) {
    if (!group.access) continue;
    for (const page of group.subItems?.length ? group.subItems : [group]) {
      if (!page.path?.startsWith('/') || pages.has(page.path)) continue;
      pages.set(page.path, { ...page, group: group.label, icon: page.icon || group.icon });
    }
  }

  const matches = [...pages.values()].filter(page =>
    (page.label + ' ' + page.english + ' ' + page.group).toLowerCase().includes(query.trim().toLowerCase())
  );
  const favorites = matches.filter(page => pins.includes(page.path));
  const others = matches.filter(page => !pins.includes(page.path));

  const renderPage = (page) => {
    const { path, label, group, icon: Icon } = page;
    const pinned = pins.includes(path);
    return (
      <li key={path}>
        <Link to={path} onClick={() => {
          dialog.current.close();
          if (window.matchMedia('(max-width: 767px)').matches) closeSidebar();
        }}>
          <Icon aria-hidden="true" />
          <span>{label}<small>{group}</small></span>
          <FiArrowUpRight aria-hidden="true" />
        </Link>
        <button type="button" aria-label={'Pin ' + label} aria-pressed={pinned}
          title={(pinned ? 'Unpin ' : 'Pin ') + label}
          onClick={() => {
            update({ pins: pinned ? pins.filter(item => item !== path) : [...pins, path] });
            search.current.focus({ preventScroll: true });
          }}>
          <FiStar fill={pinned ? 'currentColor' : 'none'} />
        </button>
      </li>
    );
  };

  return (
    <>
    {shortcutSlot && createPortal(
      <ShortcutShelf pages={pins.map(path => pages.get(path)).filter(Boolean)}
        save={paths => update({ pins: paths })} saved={saved} />, shortcutSlot)}
    <dialog id="workspace-tools" ref={dialog} aria-labelledby="workspace-tools-title"
      onClose={() => { setOpen(false); setQuery(''); dialog.current?.querySelector('.workspace-pages')?.scrollTo(0, 0); }}
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="workspace-tools-body">
        <header>
          <h2 id="workspace-tools-title">{t('Quick access')}</h2>
          <button type="button" aria-label="Close quick access" onClick={() => dialog.current.close()}><FiX /></button>
        </header>
        <label className="workspace-search">
          <FiSearch />
          <input type="search" ref={search} aria-label="Search pages" placeholder={t('Search pages or modules')}
            value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <section className="workspace-pages" aria-label="Available pages">
          {favorites.length > 0 && <><h3>{t('Pinned')}</h3><ul>{favorites.map(renderPage)}</ul></>}
          {others.length > 0 && <><h3>{t(query ? 'Matching pages' : 'More pages')}</h3><ul>{others.map(renderPage)}</ul></>}
          {open && !matches.length && <p role="status">No pages found. Try another name.</p>}
        </section>
        <footer>
          <label><input type="checkbox" checked={compact} onChange={() => update({ compact: !compact })} /> {t('Compact tables')}</label>
          <label><input type="checkbox" checked={reduced} onChange={() => update({ reduced: !reduced })} /> {t('Reduce motion')}</label>
          {!saved && <small role="status">Browser storage unavailable. Changes apply until you leave.</small>}
        </footer>
      </div>
    </dialog>
    </>
  );
}
