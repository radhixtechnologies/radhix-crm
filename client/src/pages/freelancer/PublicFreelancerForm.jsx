import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiCheckCircle, FiSend, FiShield } from 'react-icons/fi';
import { freelancerService } from '../../services/freelancerService';
import '../sales/PublicClientPortal.css';

const PublicFreelancerForm = () => {
  const { code } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', company: '', notes: '' });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    freelancerService.getPublicForm(code)
      .then((res) => setInfo(res.data?.data))
      .catch((err) => setError(err?.response?.data?.message || 'Invalid referral link.'));
  }, [code]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSending(true);
      await freelancerService.submitPublicLead(code, form);
      setSubmitted(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not submit inquiry.');
    } finally {
      setSending(false);
    }
  };

  if (error && !info) {
    return (
      <div className="pcp-shell">
        <div className="pcp-container" style={{ maxWidth: '520px' }}>
          <div className="pcp-card" style={{ textAlign: 'center', color: '#b91c1c', padding: '40px' }}>{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="pcp-shell">
      <div className="pcp-container" style={{ maxWidth: '540px' }}>
        <header className="pcp-hero" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#93c5fd', textTransform: 'uppercase' }}><FiShield /> Official Inquiry Form</div>
          <h1>{info?.companyName || 'Get a Free Consultation'}</h1>
          {info?.partnerName && <div style={{ fontSize: '13px', color: '#cbd5e1' }}>Referred by: {info.partnerName} ({info.referralCode})</div>}
        </header>

        <section className="pcp-card">
          {submitted ? (
            <div style={{ textAlign: 'center', padding: '24px' }}>
              <FiCheckCircle size={42} color="#10b981" />
              <h2>Thank You!</h2>
              <p style={{ color: '#64748b' }}>Your inquiry has been submitted. Our team will contact you shortly.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {error && <div style={{ color: '#b91c1c', fontWeight: 600, fontSize: '13px' }}>{error}</div>}
              <input className="pcp-input" required placeholder="Your Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="pcp-input" required placeholder="Phone / WhatsApp Number *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input className="pcp-input" type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <input className="pcp-input" placeholder="Company / Business Name" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              <textarea className="pcp-textarea" rows={3} placeholder="Tell us what you need..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={sending}><FiSend /> {sending ? 'Submitting...' : 'Submit Inquiry'}</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};

export default PublicFreelancerForm;
