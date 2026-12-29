import { FiChevronLeft, FiChevronRight, FiChevronsLeft, FiChevronsRight } from 'react-icons/fi';
import './PaginationBar.css';

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis-left');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis-right');
  pages.push(totalPages);
  return pages;
}

/**
 * Unified, responsive, light/dark-mode PaginationBar for both server-side
 * and client-side tables/lists.
 */
export default function PaginationBar({
  page = 1,
  limit = 10,
  total = 0,
  totalPages,
  onPageChange,
  onLimitChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemLabel = 'records',
}) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const safeLimit = Math.max(1, Number(limit) || 10);
  const computedPages = Math.max(1, totalPages || Math.ceil(safeTotal / safeLimit));
  const safePage = Math.min(Math.max(1, Number(page) || 1), computedPages);

  if (safeTotal === 0) return null;

  const from = (safePage - 1) * safeLimit + 1;
  const to = Math.min(safeTotal, safePage * safeLimit);
  const items = buildPageNumbers(safePage, computedPages);

  const go = (nextPage) => {
    if (!onPageChange) return;
    const clamped = Math.min(Math.max(1, nextPage), computedPages);
    if (clamped !== safePage) onPageChange(clamped);
  };

  return (
    <nav className="rx-pagination-bar" aria-label="Pagination">
      <div className="rx-pagination-info">
        <span>
          Showing <strong>{from.toLocaleString('en-IN')}–{to.toLocaleString('en-IN')}</strong> of{' '}
          <strong>{safeTotal.toLocaleString('en-IN')}</strong> {itemLabel}
        </span>
        {onLimitChange && (
          <label className="rx-page-size-wrap">
            <span>Rows:</span>
            <select
              className="rx-page-size-select"
              value={safeLimit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="rx-pagination-controls">
        <button
          type="button"
          className="rx-page-btn"
          onClick={() => go(1)}
          disabled={safePage <= 1}
          title="First page"
          aria-label="First page"
        >
          <FiChevronsLeft size={15} />
        </button>
        <button
          type="button"
          className="rx-page-btn"
          onClick={() => go(safePage - 1)}
          disabled={safePage <= 1}
          title="Previous page"
          aria-label="Previous page"
        >
          <FiChevronLeft size={15} />
        </button>

        {items.map((item) =>
          typeof item === 'string' ? (
            <span key={item} className="rx-page-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`rx-page-btn ${item === safePage ? 'active' : ''}`}
              onClick={() => go(item)}
              aria-current={item === safePage ? 'page' : undefined}
              aria-label={`Page ${item}`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          className="rx-page-btn"
          onClick={() => go(safePage + 1)}
          disabled={safePage >= computedPages}
          title="Next page"
          aria-label="Next page"
        >
          <FiChevronRight size={15} />
        </button>
        <button
          type="button"
          className="rx-page-btn"
          onClick={() => go(computedPages)}
          disabled={safePage >= computedPages}
          title="Last page"
          aria-label="Last page"
        >
          <FiChevronsRight size={15} />
        </button>
      </div>
    </nav>
  );
}
