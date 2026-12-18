import { createElement, useEffect, useState } from 'react';
import { FiUser, FiMapPin, FiPhone, FiBriefcase, FiCreditCard } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { userService } from '../../services/userService';
import './EditEmployeeForm.css';

const sections = [
  ['Basic Information', FiUser, [
    ['name', 'Full name', 'text', true], ['email', 'Login email', 'email', true],
    ['phone', 'Phone', 'tel'], ['alternatePhone', 'Alternate phone', 'tel'],
    ['dateOfBirth', 'Date of birth', 'date'], ['gender', 'Gender', ['male','female','other','prefer-not-to-say']],
  ]],
  ['Employment Details', FiBriefcase, [
    ['employeeId', 'Employee ID', 'text', true],
    ['department', 'Department', ['IT','HR','Finance','Sales','Management','Operations'], true],
    ['designation', 'Designation', 'text', true], ['role', 'Role', 'role'],
    ['employmentType', 'Employment type', ['full-time','part-time','intern','contract','consultant'], true],
    ['workLocation', 'Work location', ['remote','hybrid','office'], true],
    ['joiningDate', 'Joining date', 'date', true],
    ['status', 'Employee status', ['active','inactive','onboarding','terminated','resigned'], true],
    ['probationStatus', 'Probation status', ['not-started','in-progress','completed','extended'], true],
    ['probationEndDate', 'Probation end date', 'date'],
    ['managerCode', 'Manager employee ID'],
    ['attendanceSettings.shift', 'Shift', ['general', 'morning', 'evening', 'night'], true],
    ['attendanceSettings.gracePeriod', 'Grace period (minutes)', 'number', true],
  ], true],
  ['Address', FiMapPin, [
    ['address.street', 'Street'], ['address.city', 'City'], ['address.state', 'State'],
    ['address.zipCode', 'Postal code'], ['address.country', 'Country'],
  ]],
  ['Emergency Contact', FiPhone, [
    ['emergencyContact.name', 'Contact name'], ['emergencyContact.relation', 'Relationship'],
    ['emergencyContact.phone', 'Contact phone', 'tel'], ['emergencyContact.email', 'Contact email', 'email'],
    ['emergencyContact.address', 'Contact address'],
  ]],
  ['Financial Details', FiCreditCard, [['salary', 'Annual salary (INR)', 'number', true]], true],
];

function initialValue(employee, key, type) {
  if (key === 'managerCode') return employee.manager?.employeeId || '';
  const value = ['name','email','role'].includes(key)
    ? employee.user?.[key] : key.split('.').reduce((item, part) => item?.[part], employee);
  if (type === 'date') return value?.slice(0, 10) || '';
  return String(value?.slug ?? value ?? '');
}

export default function EditEmployeeForm({ initialData, onSubmit, onCancel, loading }) {
  const { roleSlug, user } = useAuth();
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');
  const manage = ['super_admin','admin','hrm_admin'].includes(roleSlug);
  const own = initialData.user?._id === user?._id;
  const currentRole = initialValue(initialData, 'role');
  const editLogin = manage && (own || roleSlug === 'super_admin' || !['admin','hrm_admin'].includes(currentRole));
  const editRole = roleSlug === 'super_admin' || (roleSlug === 'admin' && !own && editLogin);
  useEffect(() => {
    if (!editRole) return;
    let active = true;
    userService.getRoles().then(({ data }) => {
      if (active && Array.isArray(data.data)) setRoles(data.data);
    }).catch(() => { if (active) setError('Roles unavailable. Other details can still be saved.'); });
    return () => { active = false; };
  }, [editRole]);

  function submit(event) {
    event.preventDefault();
    if (loading) return;
    const changes = {};
    for (const control of event.currentTarget.elements) {
      const key = control.name;
      if (!key || control.disabled) continue;
      const value = control.value.trim();
      if (control.required && !value) {
        control.focus();
        setError('Please fill in all required fields.');
        return;
      }
      if (value === initialValue(initialData, key, control.type)) continue;
      const [parent, child] = key.split('.');
      if (child) (changes[parent] ??= {})[child] = control.type === 'number' ? Number(value) : value;
      else changes[key] = control.type === 'number' ? Number(value) :
        !value && (control.type === 'date' || key === 'gender') ? null : value;
    }
    if (!Object.keys(changes).length) return setError('No changes to save.');
    setError('');
    onSubmit(changes);
  }

  return <form className="employee-form employee-edit" onSubmit={submit}>
    {sections.map(([title, Icon, fields, adminOnly]) => adminOnly && !manage ? null :
      <section className="form-section" key={title}>
        <h3 className="form-section-title">{createElement(Icon)}{title}</h3>
        <div className="form-grid">
          {fields.map(([key, label, type = 'text', required]) => {
            const value = initialValue(initialData, key, type);
            const login = key === 'name' || key === 'email';
            const common = { name: key, defaultValue: value, required, disabled: loading || (login && !editLogin) };
            return <label className="form-group" key={key}>
              <span className="form-label">{label}{required && ' *'}</span>
              {type === 'role' ? <select className="form-select" {...common} disabled={loading || !editRole || !roles.length}>
                <option value={value}>{value.replaceAll('_',' ') || 'Keep current role'}</option>
                {roles.filter(r => r.slug && r.slug !== value && r.slug !== 'super_admin' &&
                  (roleSlug === 'super_admin' || !['admin','hrm_admin'].includes(r.slug)))
                  .map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
              </select> : Array.isArray(type) ? <select className="form-select" {...common}>
                <option value="">Select {label.toLowerCase()}</option>
                {value && !type.includes(value) && <option value={value}>{value}</option>}
                {type.map(v => <option key={v} value={v}>{v.replaceAll('-', ' ')}</option>)}
              </select> : <input className="form-input" type={type} {...common}
                min={type === 'number' ? 0 : undefined} step={key === 'salary' ? '0.01' : undefined}
                max={key === 'dateOfBirth' ? new Date().toISOString().slice(0,10) : undefined} />}
              {key === 'email' && editLogin && <small>Changing this updates the sign-in email.</small>}
            </label>;
          })}
        </div>
      </section>)}
    {error && <p role="alert">{error}</p>}
    <div className="employee-edit-actions">
      <button type="button" className="btn btn-secondary" disabled={loading} onClick={onCancel}>Cancel</button>
      <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Update Profile'}</button>
    </div>
  </form>;
}
