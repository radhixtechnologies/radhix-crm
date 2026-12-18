import { FiSearch } from 'react-icons/fi';

// One search surface for the navbar, keyboard shortcut and mobile trigger.
export default function GlobalSearch() {
  return (
    <button type="button" className="navbar-search" aria-label="Search pages and records"
      aria-keyshortcuts="Control+k Meta+k"
      onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}>
      <FiSearch aria-hidden="true" />
      <span className="workspace-search-hint">Search pages and records</span>
      <kbd className="search-shortcut">Ctrl K</kbd>
    </button>
  );
}
