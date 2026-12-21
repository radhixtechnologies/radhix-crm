import { useEffect, useRef, useState } from 'react';
import { FiSearch, FiX, FiRotateCcw, FiFilter } from 'react-icons/fi';
import './SalesFilterBar.css';

const SalesFilterBar = ({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search by name, phone, email, company...',
  searchLabel = 'Search',
  debounceMs = 0,
  quickFilters = [],
  filters = [],
  dateRange = null,
  activeChips = [],
  onClearAll,
  totalCount,
  resultLabel = 'results',
  rightSlot = null,
}) => {
  const [localSearch, setLocalSearch] = useState(searchValue);
  const [mobileOpen, setMobileOpen] = useState(true);
  const timerRef = useRef(null);

  useEffect(() => {
    setLocalSearch(searchValue || '');
  }, [searchValue]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleSearchInput = (nextVal) => {
    setLocalSearch(nextVal);
    if (!onSearchChange) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (debounceMs > 0) {
      timerRef.current = setTimeout(() => {
        onSearchChange(nextVal);
      }, debounceMs);
    } else {
      onSearchChange(nextVal);
    }
  };

  const handleClearSearch = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setLocalSearch('');
    if (onSearchChange) onSearchChange('');
  };

  const activeCount = activeChips.length;
  const hasControls = Boolean(onSearchChange) || filters.length > 0 || Boolean(dateRange);
  const hasMetaRow = activeChips.length > 0 || typeof totalCount === 'number';

  return (
    <section className="sfb-wrap" aria-label="Filters and search">
      {(quickFilters.length > 0 || rightSlot) && (
        <div className="sfb-top-row">
          {quickFilters.length > 0 ? (
            <div className="sfb-pills" role="tablist" aria-label="Quick filters">
              {quickFilters.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={Boolean(pill.active)}
                  className={`sfb-pill ${pill.tone ? `tone-${pill.tone}` : ''} ${pill.active ? 'is-active' : ''}`}
                  onClick={pill.onClick}
                >
                  <span>{pill.label}</span>
                  {pill.count !== undefined && pill.count !== null && (
                    <span className="sfb-pill-count">{pill.count}</span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div />
          )}

          {rightSlot && <div className="sfb-right-slot">{rightSlot}</div>}
        </div>
      )}

      {hasControls && (
        <div className="sfb-controls-row" style={{ display: mobileOpen ? undefined : 'none' }}>
          {onSearchChange && (
            <div className="sfb-search-group">
              <label className="sfb-field-label">{searchLabel}</label>
              <div className="sfb-search-box">
                <FiSearch className="sfb-search-icon" size={15} />
                <input
                  type="text"
                  className="sfb-search-input"
                  placeholder={searchPlaceholder}
                  value={localSearch}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && localSearch) {
                      e.stopPropagation();
                      handleClearSearch();
                    }
                  }}
                />
                {localSearch && (
                  <button
                    type="button"
                    className="sfb-search-clear"
                    onClick={handleClearSearch}
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <FiX size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {filters.map((f) => (
            <div
              key={f.key}
              className={`sfb-field-group ${f.type === 'date' ? 'is-date' : ''}`}
              style={f.minWidth ? { minWidth: f.minWidth } : undefined}
            >
              <label className="sfb-field-label" htmlFor={`sfb-${f.key}`}>
                {f.label}
              </label>
              {f.type === 'date' ? (
                <input
                  id={`sfb-${f.key}`}
                  type="date"
                  className="sfb-date-input"
                  value={f.value || ''}
                  onChange={(e) => f.onChange(e.target.value)}
                />
              ) : (
                <select
                  id={`sfb-${f.key}`}
                  className="sfb-select"
                  value={f.value ?? ''}
                  onChange={(e) => f.onChange(e.target.value)}
                >
                  {(f.options || []).map((opt) => (
                    <option key={String(opt.value)} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}

          {dateRange && (
            <>
              {Array.isArray(dateRange.dateFieldOptions) && dateRange.dateFieldOptions.length > 0 && (
                <div className="sfb-field-group">
                  <label className="sfb-field-label" htmlFor="sfb-date-field">
                    Date Type
                  </label>
                  <select
                    id="sfb-date-field"
                    className="sfb-select"
                    value={dateRange.dateField || dateRange.dateFieldOptions[0].value}
                    onChange={(e) => dateRange.onDateFieldChange(e.target.value)}
                  >
                    {dateRange.dateFieldOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sfb-field-group is-date">
                <label className="sfb-field-label" htmlFor="sfb-date-from">
                  {dateRange.fromLabel || 'From Date'}
                </label>
                <input
                  id="sfb-date-from"
                  type="date"
                  className="sfb-date-input"
                  value={dateRange.dateFrom || ''}
                  onChange={(e) => dateRange.onDateFromChange(e.target.value)}
                />
              </div>

              <div className="sfb-field-group is-date">
                <label className="sfb-field-label" htmlFor="sfb-date-to">
                  {dateRange.toLabel || 'To Date'}
                </label>
                <input
                  id="sfb-date-to"
                  type="date"
                  className="sfb-date-input"
                  value={dateRange.dateTo || ''}
                  onChange={(e) => dateRange.onDateToChange(e.target.value)}
                />
              </div>
            </>
          )}

          {onClearAll && activeCount > 0 && (
            <button type="button" className="sfb-clear-btn" onClick={onClearAll}>
              <FiRotateCcw size={13} />
              <span>Clear ({activeCount})</span>
            </button>
          )}
        </div>
      )}

      {!mobileOpen && (
        <button type="button" className="sfb-toggle-more" onClick={() => setMobileOpen(true)}>
          <FiFilter size={13} /> Show Filters
        </button>
      )}

      {hasMetaRow && (
        <div className="sfb-meta-row">
          <div className="sfb-chips">
            {activeChips.map((chip) => (
              <span key={chip.key} className="sfb-chip">
                <span>
                  {chip.label}: <strong>{chip.value}</strong>
                </span>
                {chip.onRemove && (
                  <button type="button" onClick={chip.onRemove} aria-label={`Remove ${chip.label}`}>
                    <FiX size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {typeof totalCount === 'number' && (
            <span className="sfb-count-label">
              {totalCount.toLocaleString('en-IN')} {resultLabel}
            </span>
          )}
        </div>
      )}
    </section>
  );
};

export default SalesFilterBar;
