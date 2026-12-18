import { useState } from 'react';
import { FiBookmark, FiTrash2 } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';

function readViews(key) {
  try {
    const rows = JSON.parse(localStorage.getItem(key));
    return Array.isArray(rows) ? rows.filter(row => typeof row?.name === 'string' && row.filters) : [];
  } catch {
    return [];
  }
}

function FilterLibrary({ storageKey, filters, onApply }) {
  const [views, setViews] = useState(() => readViews(storageKey));
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [removing, setRemoving] = useState(null);

  const persist = (next, feedback) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setViews(next);
      setMessage(feedback);
      setRemoving(null);
      setName('');
    } catch {
      setMessage('Browser storage is unavailable. Changes were not saved.');
    }
  };

  const save = event => {
    event.preventDefault();
    const label = name.trim();
    if (!label) return setMessage('Enter a name for these filters.');
    if (views.some(view => view.name.toLowerCase() === label.toLowerCase())) {
      return setMessage('This name is already in use.');
    }
    persist([...views, { name: label, filters }], 'Filters saved.');
  };

  const apply = view => {
    // Only restore the current screen's known scalar filter keys.
    const values = Object.fromEntries(Object.entries(filters).map(([field, current]) => {
      const stored = view.filters[field];
      return [field, typeof stored === typeof current && ['boolean', 'string'].includes(typeof stored) ? stored : current];
    }));
    onApply(values);
    setRemoving(null);
    setMessage('Applied ' + view.name + '.');
  };

  return (
    <details className="saved-filters">
      <summary><FiBookmark aria-hidden="true" /> Saved filters ({views.length})</summary>
      <div className="saved-filters-body">
        <p>Save applied filters and sorting on this browser. Search text is excluded.</p>
        <form onSubmit={save}>
          <input value={name} onChange={event => setName(event.target.value)} maxLength={48}
            placeholder="Filter name" aria-label="Filter name" required />
          <button type="submit" className="btn btn-primary">Save current filters</button>
        </form>
        {views.map(view => (
          <div className="saved-filter-row" key={view.name}>
            <button type="button" className="btn btn-outline" onClick={() => apply(view)}>{view.name}</button>
            {removing === view.name ? (
              <>
                <button type="button" className="btn btn-outline" onClick={() => setRemoving(null)}>Cancel</button>
                <button type="button" className="btn btn-danger" onClick={() =>
                  persist(views.filter(item => item.name !== view.name), 'Filter removed.')}>Confirm removal</button>
              </>
            ) : (
              <button type="button" className="btn btn-outline" aria-label={'Remove ' + view.name}
                onClick={() => setRemoving(view.name)}><FiTrash2 /></button>
            )}
          </div>
        ))}
        <span role="status">{message}</span>
      </div>
    </details>
  );
}

export default function SavedFilters({ screen, ...props }) {
  const { user } = useAuth();
  const id = user?._id || user?.id;
  if (!id) return null;
  const company = user.company?._id || user.company?.id || (typeof user.company === 'string' ? user.company : 'personal');
  const key = ['radhix', 'filters', company, id, screen].join(':');
  return <FilterLibrary key={key} storageKey={key} {...props} />;
}
