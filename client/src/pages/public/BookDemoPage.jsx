import { useState } from 'react';
import { FiCheckCircle, FiSend } from 'react-icons/fi';
import { launchService } from '../../services/launchService';
import { toast } from '../../utils/toast';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import '../../styles/pro-suite.css';
import './PublicSite.css';

export default function BookDemoPage({ mode = 'demo' }) {
  const isContact = mode === 'contact';
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    industry: 'real-estate',
    teamSize: '5-20',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await launchService.submitDemoRequest({ ...form, requestType: mode });
      setDone(true);
      toast.success('Request received! Our team will contact you soon.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <section className="pub-section" style={{ maxWidth: 680 }}>
        <div className="pub-section-head">
          <h2>{isContact ? 'Contact Our Team' : 'Book a Live Product Demo'}</h2>
          <p>{isContact ? 'Questions about plans, integrations, or enterprise rollouts? Drop us a message.' : 'See how Radhix CRM automates leads, billing, HR, and your industry workflows live.'}</p>
        </div>
        <div className="pub-card">
          {done ? (
            <div style={{ textAlign: 'center', padding: '24px 10px' }}>
              <FiCheckCircle size={44} color="#10b981" />
              <h3 style={{ marginTop: 12 }}>Request Submitted!</h3>
              <p>Our product specialist has received your details and will reach out shortly.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Full Name *</label>
                  <input className="pro-input" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Phone / WhatsApp *</label>
                  <input className="pro-input" required value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Work Email</label>
                  <input type="email" className="pro-input" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Company Name</label>
                  <input className="pro-input" value={form.company} onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Primary Industry</label>
                  <select className="pro-select" value={form.industry} onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}>
                    <option value="real-estate">Real Estate</option>
                    <option value="institute">Coaching / Education</option>
                    <option value="healthcare">Healthcare / Clinic</option>
                    <option value="retail">Retail / POS</option>
                    <option value="restaurant">Restaurant / Cafe</option>
                    <option value="salon">Salon &amp; Spa</option>
                    <option value="construction">Construction</option>
                    <option value="manufacturing">Manufacturing</option>
                    <option value="automotive">Automotive</option>
                    <option value="travel">Travel &amp; Tours</option>
                    <option value="gym">Gym &amp; Fitness</option>
                    <option value="general">Agency / General B2B</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 700 }}>Team Size</label>
                  <select className="pro-select" value={form.teamSize} onChange={(e) => setForm((p) => ({ ...p, teamSize: e.target.value }))}>
                    <option value="1-5">1–5 users</option>
                    <option value="5-20">5–20 users</option>
                    <option value="20-50">20–50 users</option>
                    <option value="50+">50+ users</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>Requirements / Message</label>
                <textarea className="pro-textarea" rows={4} value={form.message} onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))} />
              </div>
              <button type="submit" className="pub-btn pub-btn-primary pub-btn-lg" disabled={submitting}>
                <FiSend /> {submitting ? 'Submitting...' : isContact ? 'Send Message' : 'Book My Demo'}
              </button>
            </form>
          )}
        </div>
      </section>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
