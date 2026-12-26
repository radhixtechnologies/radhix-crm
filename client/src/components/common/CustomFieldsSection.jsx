import { useEffect, useState } from 'react';
import api from '../../services/api';

/**
 * Dynamically renders tenant-configured Custom Fields inside Lead / Deal / Client forms.
 */
export default function CustomFieldsSection({ entityType = 'lead', values = {}, onChange }) {
  const [fields, setFields] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/custom-fields', { params: { entityType } })
      .then((res) => {
        if (!active) return;
        const list = (res.data?.data || []).filter((f) => f.isActive !== false);
        setFields(list);
      })
      .catch(() => {
        // Keep core CRM forms usable if custom fields fail to load
      });
    return () => {
      active = false;
    };
  }, [entityType]);

  if (!fields.length) return null;

  const updateKey = (key, val) => {
    onChange?.({ ...(values || {}), [key]: val });
  };

  return (
    <div style={{ gridColumn: '1 / -1', borderTop: '1px solid rgba(148,163,184,0.28)', paddingTop: 14, marginTop: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.72, textTransform: 'uppercase', marginBottom: 10, letterSpacing: '0.04em' }}>
        Custom Fields
      </div>
      <div className="form-grid">
        {fields.map((f) => {
          const val = values?.[f.key];
          if (f.fieldType === 'checkbox') {
            return (
              <label key={f._id || f.key} className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => updateKey(f.key, e.target.checked)}
                />
                <span>{f.label}{f.required ? ' *' : ''}</span>
              </label>
            );
          }
          if (f.fieldType === 'select') {
            return (
              <div className="form-group" key={f._id || f.key}>
                <label htmlFor={`cf_${f.key}`}>{f.label}{f.required ? ' *' : ''}</label>
                <select
                  id={`cf_${f.key}`}
                  className="form-select"
                  required={Boolean(f.required)}
                  value={val ?? ''}
                  onChange={(e) => updateKey(f.key, e.target.value)}
                >
                  <option value="">Select {f.label}...</option>
                  {(f.options || []).map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            );
          }
          return (
            <div className="form-group" key={f._id || f.key}>
              <label htmlFor={`cf_${f.key}`}>{f.label}{f.required ? ' *' : ''}</label>
              <input
                id={`cf_${f.key}`}
                type={f.fieldType === 'number' ? 'number' : f.fieldType === 'date' ? 'date' : 'text'}
                className="form-input"
                placeholder={f.placeholder || ''}
                required={Boolean(f.required)}
                value={val ?? ''}
                onChange={(e) => updateKey(f.key, f.fieldType === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
