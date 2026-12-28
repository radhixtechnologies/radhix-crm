import { useCallback, useEffect, useState } from 'react';
import { FiRotateCcw, FiTrash2, FiSearch, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

const TYPES = [
  { id: 'all', label: 'All Deleted' },
  { id: 'lead', label: 'Leads' },
  { id: 'deal', label: 'Deals' },
  { id: 'task', label: 'Tasks' },
  { id: 'contract', label: 'Contracts' },
  { id: 'partner', label: 'Partners' },
  { id: 'freelancer', label: 'Freelancers' },
];

export default function RecycleBinPage() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [activeType, setActiveType] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/recycle-bin', {
        params: { type: activeType, search: search.trim() || undefined },
      });
      setItems(res.data?.data || []);
      setCounts(res.data?.counts || {});
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load recycle bin.');
    } finally {
      setLoading(false);
    }
  }, [activeType, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const handleRestore = async (item) => {
    setBusyId(item._id);
    try {
      const res = await api.post(`/recycle-bin/${item.type}/${item._id}/restore`);
      toast.success(res.data?.message || 'Record restored!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to restore record.');
    } finally {
      setBusyId('');
    }
  };

  const confirmPermanentDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      await api.delete(`/recycle-bin/${deleteTarget.type}/${deleteTarget._id}`);
      toast.success(`"${deleteTarget.title}" permanently deleted.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to permanently delete.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Recycle Bin &amp; Restore Center</h1>
          <p className="pro-hero-sub">Restore accidentally deleted Leads, Deals, Tasks, Contracts, Partners &amp; Freelancers anytime.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      <div className="pro-tabs">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`pro-tab ${activeType === t.id ? 'active' : ''}`}
            onClick={() => setActiveType(t.id)}
          >
            {t.label} {t.id !== 'all' && counts[t.id] ? `(${counts[t.id]})` : ''}
          </button>
        ))}
      </div>

      <div className="pro-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <FiSearch style={{ color: '#64748b' }} />
          <input
            className="pro-input"
            placeholder="Search deleted record name, phone, code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading deleted records...</div>
        ) : items.length === 0 ? (
          <div className="pro-empty">Recycle bin is empty. No deleted records match your filter.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Type</th>
                  <th>Module</th>
                  <th>Deleted On</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={`${item.type}-${item._id}`}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.title}</div>
                      {item.subtitle && <div style={{ fontSize: 12, color: '#64748b' }}>{item.subtitle}</div>}
                    </td>
                    <td><span className="pro-badge slate" style={{ textTransform: 'capitalize' }}>{item.type}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{item.module}</td>
                    <td>{formatDate(item.deletedAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 8 }}>
                        <button
                          type="button"
                          className="pro-btn pro-btn-primary"
                          disabled={busyId === item._id}
                          onClick={() => handleRestore(item)}
                        >
                          <FiRotateCcw /> Restore
                        </button>
                        {(isAdmin || isSuperAdmin) && (
                          <button
                            type="button"
                            className="pro-btn pro-btn-ghost"
                            style={{ color: '#dc2626' }}
                            disabled={busyId === item._id}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <FiTrash2 /> Purge
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Permanently Delete Record"
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ margin: 0, lineHeight: 1.5 }}>
            Permanently delete <strong>{deleteTarget?.title}</strong>? This action cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={confirmPermanentDelete}>Delete Forever</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
