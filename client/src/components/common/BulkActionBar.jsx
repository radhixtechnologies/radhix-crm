const BulkActionBar = ({
  selectedCount = 0,
  label = 'Manage selected records',
  onClear,
  children,
}) => {
  if (!selectedCount || selectedCount <= 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 18px',
        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        borderRadius: '10px',
        marginTop: '14px',
        marginBottom: '14px',
        color: 'white',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
        flexWrap: 'wrap',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <span
          style={{
            background: '#3b82f6',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          {selectedCount} Selected
        </span>
        <span style={{ fontSize: '13px', color: '#cbd5e1' }}>{label}</span>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              fontSize: '12px',
              textDecoration: 'underline',
              cursor: 'pointer',
            }}
          >
            Deselect All
          </button>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {children}
      </div>
    </div>
  );
};

export default BulkActionBar;
