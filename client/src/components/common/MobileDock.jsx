import { useLanguage } from '../../utils/language';
import { NavLink } from 'react-router-dom';
import { FiHome, FiSearch, FiStar, FiGrid } from 'react-icons/fi';

export default function MobileDock({ openSidebar }) {
  const { t } = useLanguage();
  return (
    <nav className="ws-dock" aria-label="Mobile shortcuts">
      <NavLink to="/dashboard"><FiHome />{t('Home')}</NavLink>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}>
        <FiSearch />Search
      </button>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-quick-access'))}>
        <FiStar />Pinned
      </button>
      <button type="button" onClick={() => openSidebar()}><FiGrid />{t('Modules')}</button>
    </nav>
  );
}
