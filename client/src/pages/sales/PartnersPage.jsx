import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiDollarSign, FiEdit, FiTrash2, FiUsers } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import Modal from '../../components/common/Modal';
import Loader from '../../components/common/Loader';
import { formatCurrency } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const PartnersPage = () => {
  const [partners, setPartners] = useState([]);
  const [summary, setSummary] = useState({ totalPartners: 0, activeCount: 0, totalReferrals: 0, totalRevenue: 0, totalEarned: 0, totalPaid: 0, totalPending: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '' });

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState({ name: '', company: '', email: '', phone: '', code: '', tier: 'silver', commissionRate: 10, totalReferrals: 0, totalRevenueGenerated: 0, notes: '' });
  const [payoutModal, setPayoutModal] = useState({ open: false, partner: null });
  const [payoutForm, setPayoutForm] = useState({ amount: '', method: 'bank_transfer', reference: '', notes: '' });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getPartners(filters);
      if (res.data?.success) {
        setPartners(res.data.data || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load partners.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (modal.editing?._id) {
        await enterpriseService.updatePartner(modal.editing._id, form);
        toast.success('Partner updated!');
      } else {
        await enterpriseService.createPartner(form);
        toast.success('Partner added!');
      }
      setModal({ open: false, editing: null });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save partner.');
    }
  };

  const handlePayout = async (e) => {
    e.preventDefault();
    try {
      await enterpriseService.recordPartnerPayout(payoutModal.partner._id, {
        ...payoutForm,
        amount: Number(payoutForm.amount),
      });
      toast.success('Commission payout recorded!');
      setPayoutModal({ open: false, partner: null });
      setPayoutForm({ amount: '', method: 'bank_transfer', reference: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record payout.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this partner?')) return;
    try {
      await enterpriseService.deletePartner(id);
      toast.success('Partner removed.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete partner.');
    }
  };

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Partners &amp; Resellers</h1>
          <p className="page-subtitle">Track referral codes, commissions earned, pending payouts &amp; partner revenue</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm({ name: '', company: '', email: '', phone: '', code: '', tier: 'silver', commissionRate: 10, totalReferrals: 0, totalRevenueGenerated: 0, notes: '' }); setModal({ open: true, editing: null }); }}>
          <FiPlus /> Add Partner
        </button>
      </div>

      <div className="workspace-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px', marginBottom: '20px' }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 700, color: '#6b7280', marginBottom: '4px' }}>
            <FiUsers style={{ flexShrink: 0 }} />
            <span>ACTIVE PARTNERS</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{summary.activeCount} / {summary.totalPartners}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>REVENUE GENERATED</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#1d4ed8' }}>{formatCurrency(summary.totalRevenue || 0)}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>COMMISSION PAID</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#059669' }}>{formatCurrency(summary.totalPaid || 0)}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>PENDING PAYOUT</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#d97706' }}>{formatCurrency(summary.totalPending || 0)}</div>
        </div>
      </div>

      <SalesFilterBar
        searchValue={filters.search}
        onSearchChange={(val) => setFilters((p) => ({ ...p, search: val }))}
        searchPlaceholder="Search partner name, company, referral code..."
        quickFilters={[
          { id: 'all', label: 'All', count: summary.totalPartners, active: !filters.status, onClick: () => setFilters((p) => ({ ...p, status: '' })) },
          { id: 'active', label: 'Active', tone: 'success', active: filters.status === 'active', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'active' ? '' : 'active' })) },
          { id: 'paused', label: 'Paused', tone: 'warning', active: filters.status === 'paused', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'paused' ? '' : 'paused' })) },
        ]}
        onClearAll={() => setFilters({ search: '', status: '' })}
        totalCount={partners.length}
        resultLabel="partners"
      />

      {loading ? <Loader /> : (
        <div className="table-container-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Partner</th>
                <th>Code &amp; Tier</th>
                <th>Commission %</th>
                <th>Revenue</th>
                <th>Earned / Paid / Due</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {partners.length ? partners.map((p) => {
                const due = Math.max(0, (p.commissionEarned || 0) - (p.commissionPaid || 0));
                return (
                  <tr key={p._id}>
                    <td><strong>{p.name}</strong><div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{p.company || p.email}</div></td>
                    <td><code style={{ fontWeight: 800, color: '#2563eb' }}>{p.code}</code><div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b' }}>{p.tier}</div></td>
                    <td><strong>{p.commissionRate}%</strong></td>
                    <td>{formatCurrency(p.totalRevenueGenerated || 0)}</td>
                    <td style={{ fontSize: '12.5px' }}>
                      <div>Earned: <strong>{formatCurrency(p.commissionEarned || 0)}</strong></div>
                      <div style={{ color: '#059669' }}>Paid: <strong>{formatCurrency(p.commissionPaid || 0)}</strong></div>
                      <div style={{ color: due > 0 ? '#d97706' : '#64748b' }}>Due: <strong>{formatCurrency(due)}</strong></div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => { setPayoutForm({ amount: String(due || ''), method: 'bank_transfer', reference: '', notes: '' }); setPayoutModal({ open: true, partner: p }); }}><FiDollarSign /> Pay</button>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setForm({ ...p }); setModal({ open: true, editing: p }); }}><FiEdit /></button>
                        <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }} onClick={() => handleDelete(p._id)}><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>No partners yet. Add referral agencies, resellers, or brokers.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={modal.open} onClose={() => setModal({ open: false, editing: null })} title={modal.editing ? 'Edit Partner' : 'Add Referral Partner'}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="form-input" required placeholder="Partner Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <input className="form-input" placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <input className="form-input" placeholder="Referral Code (auto if empty)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
            <input className="form-input" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className="form-input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <select className="form-select" value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
              <option value="silver">Silver</option>
              <option value="gold">Gold</option>
              <option value="platinum">Platinum</option>
              <option value="reseller">Reseller</option>
            </select>
            <input className="form-input" type="number" min="0" max="80" placeholder="Commission %" value={form.commissionRate} onChange={(e) => setForm({ ...form, commissionRate: e.target.value })} />
            <input className="form-input" type="number" min="0" placeholder="Referrals Count" value={form.totalReferrals} onChange={(e) => setForm({ ...form, totalReferrals: e.target.value })} />
            <input className="form-input" type="number" min="0" placeholder="Revenue Generated (₹)" value={form.totalRevenueGenerated} onChange={(e) => setForm({ ...form, totalRevenueGenerated: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModal({ open: false, editing: null })}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Partner</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={payoutModal.open} onClose={() => setPayoutModal({ open: false, partner: null })} title={`Record Payout — ${payoutModal.partner?.name || ''}`}>
        <form onSubmit={handlePayout} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="form-input" type="number" min="1" required placeholder="Payout Amount *" value={payoutForm.amount} onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })} />
          <select className="form-select" value={payoutForm.method} onChange={(e) => setPayoutForm({ ...payoutForm, method: e.target.value })}>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
          </select>
          <input className="form-input" placeholder="UTR / Reference ID" value={payoutForm.reference} onChange={(e) => setPayoutForm({ ...payoutForm, reference: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setPayoutModal({ open: false, partner: null })}>Cancel</button>
            <button type="submit" className="btn btn-primary">Record Payout</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PartnersPage;
