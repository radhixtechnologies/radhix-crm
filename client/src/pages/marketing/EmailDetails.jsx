import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiEdit2, FiSend, FiTrash2, FiMail, FiCheckCircle, FiClock } from 'react-icons/fi';
import { marketingService } from '../../services/marketingService';
import { toast } from '../../utils/toast';
import Loader from '../../components/common/Loader';
import { formatDate, formatNumber } from '../../utils/format';
import '../../styles/marketing/email-marketing.css';

const EmailDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchEmail = useCallback(async () => {
    try {
      setLoading(true);
      const res = await marketingService.getEmail(id);
      if (res.data?.success) {
        setEmail(res.data.data);
      }
    } catch (error) {
      console.error('Error loading email details:', error);
      toast.error(error?.response?.data?.message || 'Failed to load email details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchEmail();
  }, [fetchEmail]);

  const handleSendNow = async () => {
    try {
      setActionLoading(true);
      const res = await marketingService.sendEmail(id);
      if (res.data?.success) {
        setEmail(res.data.data);
        toast.success(res.data.message || 'Email campaign sent!');
      } else {
        toast.error(res.data?.message || 'Failed to send email.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to send email');
    } finally {
      setActionLoading(false);
    }
  };

  const handleTestSend = async () => {
    const testEmail = window.prompt('Enter recipient email address for test send:');
    if (!testEmail || !testEmail.trim()) return;
    try {
      setActionLoading(true);
      const res = await marketingService.sendTestEmail(id, testEmail.trim());
      toast.success(res.data?.message || `Test email sent to ${testEmail.trim()}`);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to send test email');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this email campaign?')) return;
    try {
      setActionLoading(true);
      await marketingService.deleteEmail(id);
      toast.success('Email campaign deleted.');
      navigate('/marketing/emails');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete email');
      setActionLoading(false);
    }
  };

  if (loading) return <Loader />;
  if (!email) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <p>Email campaign not found.</p>
        <button className="btn btn-secondary" onClick={() => navigate('/marketing/emails')}>
          Back to Emails
        </button>
      </div>
    );
  }

  const metrics = email.metrics || {};

  return (
    <div className="email-list-page" style={{ padding: '24px' }}>
      <div className="page-header-compact" style={{ padding: 0, marginBottom: '20px' }}>
        <div className="header-left" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/marketing/emails')}>
            <FiArrowLeft /> Back
          </button>
          <div>
            <h1 className="page-title-compact">{email.subject}</h1>
            <p className="page-subtitle-compact">
              From: {email.fromName} ({email.fromEmail}) • Status: <strong style={{ textTransform: 'capitalize' }}>{email.status}</strong>
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={handleTestSend} disabled={actionLoading}>
            <FiMail /> Send Test
          </button>
          {email.status !== 'sent' && (
            <button className="btn btn-primary" onClick={handleSendNow} disabled={actionLoading}>
              <FiSend /> Send Now
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => navigate(`/marketing/emails/${id}/edit`)} disabled={actionLoading}>
            <FiEdit2 /> Edit
          </button>
          <button className="btn btn-secondary" onClick={handleDelete} disabled={actionLoading} style={{ color: '#dc2626' }}>
            <FiTrash2 /> Delete
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Sent</div>
          <div style={{ fontSize: '22px', fontWeight: 700 }}>{formatNumber(metrics.sent || 0)}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Opened</div>
          <div style={{ fontSize: '22px', fontWeight: 700 }}>{formatNumber(metrics.opened || 0)} ({Number(email.openRate || 0).toFixed(1)}%)</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Clicked</div>
          <div style={{ fontSize: '22px', fontWeight: 700 }}>{formatNumber(metrics.clicked || 0)} ({Number(email.clickRate || 0).toFixed(1)}%)</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Campaign / Date</div>
          <div style={{ fontSize: '14px', fontWeight: 600, marginTop: '4px' }}>
            {email.campaign?.name || 'Standalone'}
            <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 400, marginTop: '2px' }}>
              {email.sentDate ? <><FiCheckCircle /> Sent {formatDate(email.sentDate)}</> : <><FiClock /> Created {formatDate(email.createdAt)}</>}
            </div>
          </div>
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px' }}>
        <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px', color: '#111827' }}>Email Content Preview</h3>
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6', color: '#374151', fontSize: '14px', background: '#f9fafb', padding: '16px', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
          {email.body || 'No email body content.'}
        </div>
      </div>
    </div>
  );
};

export default EmailDetails;
