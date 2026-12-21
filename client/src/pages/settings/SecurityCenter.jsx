import { useCallback, useEffect, useState } from 'react';
import { FiShield, FiLock, FiEyeOff, FiDownload, FiKey, FiCheckCircle, FiSave } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import { launchService } from '../../services/launchService';
import Loader from '../../components/common/Loader';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const SecurityCenter = () => {
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [policy, setPolicy] = useState({
    maskLeadContactForReps: false,
    disableCsvExportForReps: false,
    enforce2FAForAdmins: false,
    sessionTimeoutMinutes: 10080,
  });

  // Personal 2FA Authenticator (uses existing /api/auth/factor/*)
  const [twoFaStatus, setTwoFaStatus] = useState({ enabled: false });
  const [twoFaPassword, setTwoFaPassword] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaSetup, setTwoFaSetup] = useState(null);
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [delPassword, setDelPassword] = useState('');
  const [delReason, setDelReason] = useState('');
  const [delBusy, setDelBusy] = useState(false);

  const handleRequestDeletion = async (e) => {
    e.preventDefault();
    if (!delPassword) return toast.error('Enter your password to confirm.');
    try {
      setDelBusy(true);
      const res = await launchService.requestWorkspaceDeletion(delPassword, delReason);
      toast.success(res.data?.message || 'Deletion request submitted.');
      setDelPassword('');
      setDelReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit request.');
    } finally {
      setDelBusy(false);
    }
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [secRes, faRes] = await Promise.allSettled([
        enterpriseService.getWorkspaceSecurity(),
        enterpriseService.getTwoFactorStatus(),
      ]);
      if (secRes.status === 'fulfilled' && secRes.value.data?.success) {
        setPolicy(secRes.value.data.data || {});
        setCanManage(Boolean(secRes.value.data.canManage));
      }
      if (faRes.status === 'fulfilled' && faRes.value.data?.success) {
        setTwoFaStatus(faRes.value.data.data || { enabled: false });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSavePolicy = async () => {
    try {
      setSaving(true);
      const res = await enterpriseService.updateWorkspaceSecurity(policy);
      if (res.data?.success) {
        setPolicy(res.data.data);
        toast.success('Workspace security policies saved!');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update security policies.');
    } finally {
      setSaving(false);
    }
  };

  const handleStart2FA = async () => {
    if (!twoFaPassword) return toast.error('Enter your current password first.');
    try {
      setTwoFaBusy(true);
      const res = await enterpriseService.startTwoFactorSetup(twoFaPassword);
      setTwoFaSetup(res.data?.data || null);
      toast.info('Scan/add secret in Authenticator app, then enter the 6-digit code.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to start 2FA setup.');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleConfirm2FA = async () => {
    if (!twoFaCode || !twoFaPassword) return toast.error('Enter password and 6-digit code.');
    try {
      setTwoFaBusy(true);
      const res = await enterpriseService.confirmTwoFactorSetup(twoFaPassword, twoFaCode);
      toast.success('Two-factor authentication enabled!');
      setTwoFaSetup({ ...twoFaSetup, recoveryCodes: res.data?.data?.recoveryCodes || [] });
      setTwoFaCode('');
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Invalid verification code.');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleDisable2FA = async () => {
    if (!twoFaPassword || !twoFaCode) return toast.error('Enter password and authenticator/recovery code.');
    try {
      setTwoFaBusy(true);
      await enterpriseService.disableTwoFactor(twoFaPassword, twoFaCode);
      setTwoFaSetup(null);
      setTwoFaCode('');
      setTwoFaPassword('');
      toast.success('2FA disabled.');
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not disable 2FA.');
    } finally {
      setTwoFaBusy(false);
    }
  };

  if (loading) return <Loader />;

  const toggleCard = (key, icon, title, desc) => {
    const Icon = icon;
    const checked = Boolean(policy[key]);
    return (
      <label
        key={key}
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '18px',
          borderRadius: '14px',
          border: checked ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
          background: checked ? 'rgba(37, 99, 235, 0.05)' : 'var(--bg-surface, #ffffff)',
          cursor: canManage ? 'pointer' : 'default',
          transition: 'all 0.16s ease',
        }}
      >
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: checked ? '#2563eb' : '#f1f5f9', color: checked ? '#fff' : '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon size={18} />
          </div>
          <div>
            <strong style={{ display: 'block', fontSize: '14.5px', color: 'var(--text-main)' }}>{title}</strong>
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.4 }}>{desc}</span>
          </div>
        </div>
        <input
          type="checkbox"
          disabled={!canManage}
          checked={checked}
          onChange={(e) => setPolicy((p) => ({ ...p, [key]: e.target.checked }))}
          style={{ width: '18px', height: '18px', accentColor: '#2563eb', flexShrink: 0, marginTop: '4px' }}
        />
      </label>
    );
  };

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Security &amp; Anti-Data-Theft</h1>
          <p className="page-subtitle">Protect customer contact data, restrict bulk CSV exports, and manage Authenticator 2FA</p>
        </div>
        {canManage && (
          <div className="header-actions">
            <button className="btn btn-primary" onClick={handleSavePolicy} disabled={saving}>
              <FiSave /> {saving ? 'Saving...' : 'Save Policies'}
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
        <section style={{ background: 'var(--bg-surface, #fff)', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '18px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FiShield color="#2563eb" /> Workspace Data Protection
          </h2>
          {!canManage && (
            <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#fef3c7', color: '#92400e', fontSize: '12.5px', fontWeight: 600 }}>
              View only — only Workspace Administrators can modify these policies.
            </div>
          )}
          {toggleCard(
            'maskLeadContactForReps',
            FiEyeOff,
            'Mask Lead Phone & Email for Sales Reps',
            'Sales reps see ••••••3210 and a****@domain.com instead of full numbers/emails. Admins & managers always see full details.'
          )}
          {toggleCard(
            'disableCsvExportForReps',
            FiDownload,
            'Block CSV Export for Sales Reps',
            'Prevents bulk downloading of Leads & Follow-ups CSV files by non-admin staff (returns 403).'
          )}
          {toggleCard(
            'enforce2FAForAdmins',
            FiLock,
            'Require 2FA Policy for Admins',
            'Marks workspace as requiring Authenticator 2FA for administrator accounts.'
          )}
        </section>

        <section style={{ background: 'var(--bg-surface, #fff)', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '18px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FiKey color="#059669" /> My Two-Factor Authentication (2FA)
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px', background: twoFaStatus.enabled ? '#ecfdf5' : '#f1f5f9', color: twoFaStatus.enabled ? '#047857' : '#475569', fontWeight: 700, fontSize: '13px', width: 'fit-content' }}>
            <FiCheckCircle /> {twoFaStatus.enabled ? '2FA Enabled (Protected)' : '2FA Not Enabled Yet'}
          </div>

          <input
            type="password"
            className="form-input"
            placeholder="Current account password"
            value={twoFaPassword}
            onChange={(e) => setTwoFaPassword(e.target.value)}
          />

          {!twoFaStatus.enabled ? (
            <>
              <button type="button" className="btn btn-primary" disabled={twoFaBusy} onClick={handleStart2FA}>
                {twoFaBusy ? 'Starting...' : 'Generate Authenticator Secret'}
              </button>
              {twoFaSetup?.secret && (
                <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '12px', color: '#475569' }}>Add this secret key in Google Authenticator / Authy:</div>
                  <code style={{ fontSize: '15px', fontWeight: 800, wordBreak: 'break-all', color: '#0f172a' }}>{twoFaSetup.secret}</code>
                  <input className="form-input" placeholder="Enter 6-digit code" value={twoFaCode} onChange={(e) => setTwoFaCode(e.target.value)} />
                  <button type="button" className="btn btn-primary" disabled={twoFaBusy} onClick={handleConfirm2FA}>
                    Confirm &amp; Enable 2FA
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input className="form-input" placeholder="Authenticator or recovery code" value={twoFaCode} onChange={(e) => setTwoFaCode(e.target.value)} />
              <button type="button" className="btn" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }} disabled={twoFaBusy} onClick={handleDisable2FA}>
                Disable 2FA
              </button>
            </div>
          )}

          {Array.isArray(twoFaSetup?.recoveryCodes) && twoFaSetup.recoveryCodes.length > 0 && (
            <div style={{ padding: '12px', borderRadius: '10px', background: '#fef3c7', color: '#92400e', fontSize: '12px' }}>
              <strong>Save these recovery codes safely:</strong>
              <div style={{ fontFamily: 'monospace', marginTop: '6px' }}>{twoFaSetup.recoveryCodes.join('  •  ')}</div>
            </div>
          )}
        </section>
      </div>

      {canManage && (
        <section style={{ marginTop: '20px', background: 'var(--bg-surface, #fff)', border: '1px solid #fecaca', borderRadius: '18px', padding: '20px 22px' }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '16px', color: '#b91c1c' }}>DPDP / GDPR Data Governance — Workspace Deletion Request</h3>
          <p style={{ margin: '0 0 14px', fontSize: '13px', color: '#64748b' }}>
            Submit a verified request to purge this workspace. Requests are logged in Audit Trail and reviewed before final permanent removal.
          </p>
          <form onSubmit={handleRequestDeletion} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <input type="text" className="form-input" style={{ flex: '2 1 220px' }} placeholder="Reason (optional)" value={delReason} onChange={(e) => setDelReason(e.target.value)} />
            <input type="password" className="form-input" style={{ flex: '1 1 180px' }} placeholder="Confirm your password *" value={delPassword} onChange={(e) => setDelPassword(e.target.value)} />
            <button type="submit" className="btn" style={{ background: '#dc2626', color: '#fff' }} disabled={delBusy}>
              {delBusy ? 'Submitting...' : 'Request Deletion'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
};

export default SecurityCenter;
