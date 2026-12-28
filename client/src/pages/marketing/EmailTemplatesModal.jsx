import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiPlus, FiTrash2, FiX, FiLayout } from 'react-icons/fi';
import api from '../../services/api';
import toast from '../../utils/toast';

export default function EmailTemplatesModal({ isOpen, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'proposal',
    subject: '',
    heading: 'Exclusive Offer from Our Team',
    paragraph: 'Hi there! We put together a tailored CRM plan to help your team close deals faster.',
    buttonLabel: 'Book Quick Demo',
    buttonUrl: 'https://crm.radhix.com/book-demo',
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/launch-suite/email-templates');
      setTemplates(res.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load email templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const blocks = [
        { type: 'heading', text: form.heading },
        { type: 'paragraph', text: form.paragraph },
        ...(form.buttonLabel && form.buttonUrl ? [{ type: 'button', label: form.buttonLabel, url: form.buttonUrl }] : []),
      ];
      await api.post('/launch-suite/email-templates', {
        name: form.name,
        category: form.category,
        subject: form.subject,
        blocks,
      });
      toast.success('Email block template saved');
      setForm((f) => ({ ...f, name: '', subject: '' }));
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl) => {
    if (!window.confirm(`Delete email template "${tpl.name}"?`)) return;
    try {
      await api.delete(`/launch-suite/email-templates/${tpl._id}`);
      toast.success('Template deleted');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete template');
    }
  };

  return createPortal(
    <div className="pro-modal-backdrop" onClick={onClose}>
      <div className="pro-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
        <div className="pro-modal-head">
          <h3><FiLayout /> Block Email Templates</h3>
          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={onClose}>
            <FiX />
          </button>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, paddingTop: 10, marginBottom: 16 }}>
          <div>
            <label className="pro-label">Template Name *</label>
            <input className="pro-input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Follow-up Deck" />
          </div>
          <div>
            <label className="pro-label">Category</label>
            <select className="pro-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
              <option value="welcome">Welcome</option>
              <option value="followup">Follow-up</option>
              <option value="proposal">Proposal</option>
              <option value="renewal">Renewal</option>
              <option value="newsletter">Newsletter</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="pro-label">Email Subject *</label>
            <input className="pro-input" required value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} placeholder="Quick proposal recap for your team" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="pro-label">Heading Block</label>
            <input className="pro-input" value={form.heading} onChange={(e) => setForm((f) => ({ ...f, heading: e.target.value }))} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label className="pro-label">Body Paragraph Block</label>
            <textarea className="pro-textarea" rows={3} value={form.paragraph} onChange={(e) => setForm((f) => ({ ...f, paragraph: e.target.value }))} />
          </div>
          <div>
            <label className="pro-label">CTA Button Label</label>
            <input className="pro-input" value={form.buttonLabel} onChange={(e) => setForm((f) => ({ ...f, buttonLabel: e.target.value }))} />
          </div>
          <div>
            <label className="pro-label">CTA URL (https://...)</label>
            <input className="pro-input" value={form.buttonUrl} onChange={(e) => setForm((f) => ({ ...f, buttonUrl: e.target.value }))} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>
              <FiPlus /> {saving ? 'Saving...' : 'Save Block Template'}
            </button>
          </div>
        </form>

        <div>
          <h4 style={{ margin: '0 0 8px' }}>Saved Templates ({templates.length})</h4>
          {loading ? (
            <p style={{ color: '#64748b', fontSize: 13 }}>Loading...</p>
          ) : templates.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: 13 }}>No reusable templates saved yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {templates.map((tpl) => (
                <div key={tpl._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 12px', border: '1px solid var(--border, #e2e8f0)', borderRadius: 10 }}>
                  <div>
                    <strong>{tpl.name}</strong> <span style={{ fontSize: 11.5, color: '#64748b' }}>({tpl.category})</span>
                    <div style={{ fontSize: 12.5, color: '#64748b' }}>{tpl.subject}</div>
                  </div>
                  <button type="button" className="pro-btn pro-btn-danger pro-btn-sm" onClick={() => handleDelete(tpl)}>
                    <FiTrash2 />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
