import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import Loader from '../../components/common/Loader';
import CustomFieldsSection from '../../components/common/CustomFieldsSection';
import { toast } from '../../utils/toast';
import '../../styles/sales/lead-form.css';

const AddClient = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    industry: '',
    gstin: '',
    pan: '',
    stateCode: '',
    address: {
      street: '',
      city: '',
      state: '',
      zipCode: '',
      country: 'India',
    },
    status: 'active',
    customFields: {},
  });

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    salesService.getClient(id)
      .then((res) => {
        if (!mounted || !res.data?.success || !res.data?.data) return;
        const c = res.data.data;
        setFormData({
          name: c.name || '',
          email: c.email || '',
          phone: c.phone || '',
          company: c.company || '',
          industry: c.industry || '',
          gstin: c.gstin || '',
          pan: c.pan || '',
          stateCode: c.stateCode || '',
          address: {
            street: c.address?.street || '',
            city: c.address?.city || '',
            state: c.address?.state || '',
            zipCode: c.address?.zipCode || '',
            country: c.address?.country || 'India',
          },
          status: c.status || 'active',
          customFields: c.customFields && typeof c.customFields === 'object' ? c.customFields : {},
        });
      })
      .catch((err) => console.error('Error loading client:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [id]);

  const updateAddress = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      address: { ...prev.address, [field]: value },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      if (isEdit) {
        await salesService.updateClient(id, formData);
        toast.success('Client updated successfully!');
        navigate(`/sales/clients/${id}`);
      } else {
        const res = await salesService.createClient(formData);
        const createdId = res?.data?.data?._id;
        toast.success('Client created successfully!');
        navigate(createdId ? `/sales/clients/${createdId}` : '/sales/clients');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${isEdit ? 'update' : 'create'} client`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="lead-form-page-wrapper">
      <div className="page-header-compact">
        <div className="header-left">
          <button
            className="btn-back"
            onClick={() => navigate(isEdit ? `/sales/clients/${id}` : '/sales/clients')}
            title="Back"
            type="button"
          >
            <FiArrowLeft size={20} style={{ strokeWidth: 2.5 }} />
          </button>
          <div className="header-title-section">
            <h1 className="page-title-compact">{isEdit ? 'Edit Client' : 'Create Client'}</h1>
            <p className="page-subtitle-compact">
              {isEdit ? 'Update client profile, billing, GST & address details' : 'Add a new client to start tracking payments, assets & documents'}
            </p>
          </div>
        </div>
      </div>

      <div className="lead-form-content" style={{ maxWidth: '940px', margin: '0 auto' }}>
        <form className="lead-form" onSubmit={handleSubmit}>
          <h3 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>Basic Details</h3>
          <div className="form-grid">
            <div className="form-group">
              <label>Contact Name *</label>
              <input
                type="text"
                className="form-input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                className="form-input"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Phone</label>
              <input
                type="tel"
                className="form-input"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Company *</label>
              <input
                type="text"
                className="form-input"
                value={formData.company}
                onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Industry</label>
              <input
                type="text"
                className="form-input"
                value={formData.industry}
                onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Status *</label>
              <select
                className="form-select"
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                required
              >
                <option value="active">Active</option>
                <option value="prospect">Prospect</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <h3 style={{ margin: '24px 0 14px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>Tax &amp; Billing Details</h3>
          <div className="form-grid">
            <div className="form-group">
              <label>GSTIN</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 27ABCDE1234F1Z5"
                value={formData.gstin}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="form-group">
              <label>PAN</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. ABCDE1234F"
                value={formData.pan}
                onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="form-group">
              <label>State Code</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 27"
                value={formData.stateCode}
                onChange={(e) => setFormData({ ...formData, stateCode: e.target.value })}
              />
            </div>
          </div>

          <h3 style={{ margin: '24px 0 14px', fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>Billing Address</h3>
          <div className="form-grid">
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label>Street Address</label>
              <input
                type="text"
                className="form-input"
                placeholder="Building, floor, street..."
                value={formData.address.street}
                onChange={(e) => updateAddress('street', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>City</label>
              <input
                type="text"
                className="form-input"
                value={formData.address.city}
                onChange={(e) => updateAddress('city', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>State</label>
              <input
                type="text"
                className="form-input"
                value={formData.address.state}
                onChange={(e) => updateAddress('state', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>PIN / ZIP Code</label>
              <input
                type="text"
                className="form-input"
                value={formData.address.zipCode}
                onChange={(e) => updateAddress('zipCode', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Country</label>
              <input
                type="text"
                className="form-input"
                value={formData.address.country}
                onChange={(e) => updateAddress('country', e.target.value)}
              />
            </div>
            <CustomFieldsSection
              entityType="client"
              values={formData.customFields}
              onChange={(next) => setFormData((prev) => ({ ...prev, customFields: next }))}
            />
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => navigate(isEdit ? `/sales/clients/${id}` : '/sales/clients')}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isEdit ? 'Update Client' : 'Create Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddClient;
