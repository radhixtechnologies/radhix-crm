import { useLanguage } from '../../utils/language';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiPlus, FiSliders, FiCheck, FiChevronLeft, FiChevronRight, FiX, FiStar } from 'react-icons/fi';

export default function ShortcutShelf({ pages, save, saved }) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const paths = pages.map(page => page.path);
  const move = (from, to) => {
    if (from < 0 || from === to || to < 0 || to >= paths.length) return;
    const next = [...paths];
    next.splice(to, 0, next.splice(from, 1)[0]);
    save(next);
  };

  return (
    <section className="ws-shelf" aria-label="Dashboard shortcuts">
      <div className="ws-shelf-heading">
        <strong><FiStar />{t('My shortcuts')}</strong>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-quick-access'))}>
          <FiPlus />Pin pages
        </button>
        {!!paths.length && <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? <><FiCheck />{t('Done')}</> : <><FiSliders />{t('Arrange')}</>}
        </button>}
      </div>
      {!!paths.length && <div className="ws-tiles">
        {pages.map((page, index) => {
          const { path, icon: Icon, label, group } = page;
          return (
          <div key={path} draggable={editing}
            onDragStart={event => event.dataTransfer.setData('application/x-workspace-path', path)}
            onDragOver={event => { if (editing) event.preventDefault(); }}
            onDrop={event => {
              event.preventDefault();
              if (editing) move(paths.indexOf(event.dataTransfer.getData('application/x-workspace-path')), index);
            }}>
            <Link draggable={false} to={path} title={label}><Icon /><span><small>{group}</small>{label}</span></Link>
            {editing && <div className="ws-position">
              <button type="button" aria-label={'Move earlier ' + label} disabled={!index} onClick={() => move(index, index - 1)}><FiChevronLeft /></button>
              <button type="button" aria-label={'Move later ' + label} disabled={index === paths.length - 1} onClick={() => move(index, index + 1)}><FiChevronRight /></button>
              <button type="button" aria-label={'Unpin ' + label} onClick={() => save(paths.filter(item => item !== path))}><FiX /></button>
            </div>}
          </div>
          );
        })}
      </div>}
      {!saved && <small role="status">Could not save shortcuts on this device.</small>}
    </section>
  );
}
