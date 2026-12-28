import { useEffect, useState } from 'react';
import { FiArrowLeft } from 'react-icons/fi';
import { useNavigate, useParams } from 'react-router-dom';
import { salesService } from '../../services/salesService';
import { useAuth } from '../../context/AuthContext';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import CustomFieldsSection from '../../components/common/CustomFieldsSection';
import '../../styles/sales/lead-form.css';

const AddLead = () => {
  const navigate = useNavigate();
  const [matched, setMatched] = useState(null);
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [loadingExisting, setLoadingExisting] = useState(Boolean(id));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [owners, setOwners] = useState([]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    source: 'website',
    followUpDate: '',
    followUpTime: '',
    initialRemark: '',
    customFields: {},
  });
  useUnsavedChanges(!isSubmitting && !matched && Boolean(form.name || form.phone || form.email));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    salesService.getLeadOwners()
      .then((response) => setOwners(response.data?.data || []))
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Unable to load Sales owners.');
      });
  }, [isAdmin]);

  useEffect(() => {
    if (!id) return;

    salesService
      .getLead(id)
      .then((response) => {
        const lead = response.data?.data;
        if (lead) {
          setForm({
            ...lead,
            followUpDate: lead.followUpDate ? new Date(lead.followUpDate).toISOString().slice(0, 10) : '',
            followUpTime: lead.followUpTime || '',
            initialRemark: '',
            customFields: lead.customFields && typeof lead.customFields === 'object' ? lead.customFields : {},
          });
        }
      })
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Unable to load lead.');
      })
      .finally(() => setLoadingExisting(false));
  }, [id]);

  const update = (event) =>
    setForm({ ...form, [event.target.name]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        company: form.company,
        source: form.source || 'website',
        assignedTo: typeof form.assignedTo === 'object' ? (form.assignedTo?._id || '') : (form.assignedTo || ''),
        followUpDate: form.followUpDate || null,
        followUpTime: form.followUpDate ? (form.followUpTime || '') : '',
        initialRemark: form.initialRemark || '',
        customFields: form.customFields || {},
      };
      if (id) {
        await salesService.updateLead(id, payload);
      } else {
        const response = await salesService.createLead(payload);
        if (response.data?.isDuplicate) {
          setMatched(response.data.data || { name: form.name });
          return;
        }
      }
      navigate('/sales/leads');
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to ${id ? 'update' : 'create'} lead.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForceCreate = async () => {
    setIsSubmitting(true);
    try {
      await salesService.createLead({
        name: form.name,
        email: form.email,
        phone: form.phone,
        company: form.company,
        source: form.source || 'website',
        assignedTo: typeof form.assignedTo === 'object' ? (form.assignedTo?._id || '') : (form.assignedTo || ''),
        followUpDate: form.followUpDate || null,
        followUpTime: form.followUpDate ? (form.followUpTime || '') : '',
        initialRemark: form.initialRemark || '',
        customFields: form.customFields || {},
        allowDuplicate: true,
      });
      navigate('/sales/leads');
    } catch (requestError) {
      setMatched(null);
      setError(requestError.response?.data?.message || 'Unable to create lead.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (matched) return (
    <section className="lb-match" role="status">
      <h2>Existing lead matched</h2>
      <p>
        We matched <strong>{matched.name || form.name}</strong> and logged this as a re-inquiry remark. No duplicate was created.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
        {matched._id && (
          <button className="btn btn-primary" onClick={() => navigate(`/sales/leads/${matched._id}`)}>
            Open existing lead
          </button>
        )}
        <button className="btn btn-secondary" disabled={isSubmitting} onClick={handleForceCreate}>
          {isSubmitting ? 'Creating...' : 'Create anyway'}
        </button>
        <button className="btn btn-secondary" onClick={() => navigate('/sales/leads')}>Back to leads</button>
        <button className="btn btn-secondary" onClick={() => { setMatched(null); setForm(prev => ({ ...prev, name: '', phone: '', email: '', company: '', initialRemark: '', followUpDate: '', followUpTime: '' })); }}>Add another lead</button>
      </div>
    </section>
  );

  if (loadingExisting) {
    return <div className="loading-container">Loading lead...</div>;
  }

  return (
    <div className="lead-form-page-wrapper add-lead-page">
      <div className="page-header-compact">
        <div className="header-left">
          <button
            className="btn-back"
            type="button"
            onClick={() => navigate('/sales/leads')}
            aria-label="Back to Leads"
          >
            <FiArrowLeft size={20} />
          </button>
          <div className="header-title-section">
            <h1 className="page-title-compact">
              {id ? 'Edit Lead' : 'Add Lead'}
            </h1>
            <p className="page-subtitle-compact">
              {id ? 'Update sales lead details' : 'Create a new sales lead'}
            </p>
          </div>
        </div>
      </div>

      <div className="lead-form-content">
        <form className="lead-form" onSubmit={submit}>
          {error && <div className="alert alert-warning">{error}</div>}

          <div className="form-grid">
            {[
              { key: 'name', label: 'Name', type: 'text', required: true },
              { key: 'email', label: 'Email', type: 'email', required: false },
              { key: 'phone', label: 'Phone', type: 'tel', required: false },
              { key: 'company', label: 'Company', type: 'text', required: false },
              { key: 'source', label: 'Source', type: 'select', required: false },
            ].map((field) => (
              <div className="form-group" key={field.key}>
                <label htmlFor={field.key}>{field.label}{field.required ? ' *' : ''}</label>

                {field.type === 'select' ? (
                  <select
                    id={field.key}
                    name={field.key}
                    className="form-select"
                    value={form[field.key] || 'website'}
                    onChange={update}
                  >
                    <option value="website">Website</option>
                    <option value="justdial">Justdial</option>
                    <option value="indiamart">IndiaMART</option>
                    <option value="tradeindia">TradeIndia</option>
                    <option value="meta">Meta Ads</option>
                    <option value="referral">Referral</option>
                    <option value="social-media">Social Media</option>
                    <option value="email">Email</option>
                    <option value="phone">Phone</option>
                    <option value="campaign">Campaign</option>
                    <option value="other">Other</option>
                  </select>
                ) : (
                  <input
                    id={field.key}
                    name={field.key}
                    type={field.type}
                    className="form-input"
                    value={form[field.key] || ''}
                    onChange={update}
                    required={field.required}
                  />
                )}
              </div>
            ))}
            {isAdmin && (
              <div className="form-group">
                <label htmlFor="assignedTo">Sales owner</label>
                <select
                  id="assignedTo"
                  name="assignedTo"
                  className="form-select"
                  value={typeof form.assignedTo === 'object' ? form.assignedTo?._id || '' : form.assignedTo || ''}
                  onChange={update}
                >
                  <option value="">Unassigned</option>
                  {owners.map((owner) => (
                    <option key={owner._id} value={owner._id}>
                      {owner.user?.name || owner.employeeId}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="followUpDate">Next Follow-up Date (Optional)</label>
              <input
                id="followUpDate"
                name="followUpDate"
                type="date"
                className="form-input"
                value={form.followUpDate || ''}
                onChange={update}
              />
            </div>
            <div className="form-group">
              <label htmlFor="followUpTime">Follow-up Time (Optional)</label>
              <input
                id="followUpTime"
                name="followUpTime"
                type="time"
                className="form-input"
                value={form.followUpTime || ''}
                onChange={update}
              />
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="initialRemark">Follow-up Note / Remark (Optional)</label>
              <input
                id="initialRemark"
                name="initialRemark"
                type="text"
                className="form-input"
                placeholder="e.g., Interested in 3BHK brochure, call back at 5 PM"
                value={form.initialRemark || ''}
                onChange={update}
              />
            </div>
            <CustomFieldsSection
              entityType="lead"
              values={form.customFields}
              onChange={(next) => setForm((prev) => ({ ...prev, customFields: next }))}
            />
          </div>

          <div className="form-actions">
            <button className="btn btn-secondary" type="button" onClick={() => navigate('/sales/leads')}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : id ? 'Update Lead' : 'Create Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddLead;
