import '../../styles/dashboard.css';

const Loader = ({ message = 'Loading...', variant = 'skeleton' }) => {
  if (variant === 'spinner') {
    return (
      <div className="loader" role="status" aria-live="polite">
        <div>
          <div className="spinner" />
          <p className="loader-status-text">{message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="loader loader-skeleton-shell" role="status" aria-live="polite">
      <div className="skeleton-stage">
        <div className="skeleton-head-row">
          <div className="skeleton-line skeleton-title skeleton-shimmer" />
          <div className="skeleton-line skeleton-chip skeleton-shimmer" />
        </div>

        <div className="skeleton-kpi-grid">
          <div className="skeleton-kpi-card skeleton-shimmer" />
          <div className="skeleton-kpi-card skeleton-shimmer" />
          <div className="skeleton-kpi-card skeleton-shimmer" />
          <div className="skeleton-kpi-card skeleton-shimmer" />
        </div>

        <div className="skeleton-table-card">
          <div className="skeleton-row skeleton-shimmer" />
          <div className="skeleton-row skeleton-shimmer" />
          <div className="skeleton-row skeleton-shimmer" />
          <div className="skeleton-row skeleton-shimmer" />
          <div className="skeleton-row short skeleton-shimmer" />
        </div>

        <p className="loader-status-text">{message}</p>
      </div>
    </div>
  );
};

export default Loader;
