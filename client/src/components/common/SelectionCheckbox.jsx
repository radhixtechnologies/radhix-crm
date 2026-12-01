export const SelectAllCheckbox = ({
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
  title = 'Select all on this page',
}) => (
  <input
    type="checkbox"
    checked={Boolean(checked)}
    disabled={disabled}
    ref={(el) => {
      if (el) el.indeterminate = Boolean(indeterminate);
    }}
    onChange={onChange}
    title={title}
    aria-label={title}
    style={{
      cursor: disabled ? 'not-allowed' : 'pointer',
      width: '16px',
      height: '16px',
      accentColor: '#3b82f6',
      verticalAlign: 'middle',
    }}
  />
);

export const RowCheckbox = ({
  checked,
  disabled = false,
  onChange,
  title = 'Select row',
}) => (
  <input
    type="checkbox"
    checked={Boolean(checked)}
    disabled={disabled}
    onChange={onChange}
    onClick={(e) => e.stopPropagation()}
    title={title}
    aria-label={title}
    style={{
      cursor: disabled ? 'not-allowed' : 'pointer',
      width: '16px',
      height: '16px',
      accentColor: '#3b82f6',
      verticalAlign: 'middle',
    }}
  />
);
