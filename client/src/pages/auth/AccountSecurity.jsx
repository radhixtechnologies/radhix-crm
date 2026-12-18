import { useEffect, useState } from 'react';
import { FiShield } from 'react-icons/fi';
import { authService } from '../../services/authService';

function Sessions() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [retry, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setError('');
    authService.getSessions().then(result => {
      if (active) setRows(result.data);
    }).catch(() => { if (active) setError('Unable to load sessions.'); });
    return () => { active = false; };
  }, [retry]);

  async function revoke(row) {
    if (!window.confirm('Sign out this other session?')) return;
    setBusy(true);
    try {
      await authService.revokeSession(row._id);
      setRows(old => old.filter(item => item._id !== row._id));
      setError('');
    } catch { setError('Unable to end session. Refresh to check its status.'); }
    finally { setBusy(false); }
  }

  return <section className="device-list">
    <h2>Active sessions</h2>
    <button type="button" className="btn btn-outline" disabled={busy} onClick={() => refresh(n => n + 1)}>Refresh</button>
    {error && <p role="alert">{error}</p>}
    {!rows && !error && <p>Loading sessions...</p>}
    {rows?.map(row => <article key={row._id}>
      <strong>{row.current ? 'This session' : 'Other session'}</strong>
      <small>Signed in {new Date(row.createdAt).toLocaleString()}</small>
      <details><summary>Device details</summary>{row.userAgent || 'Unavailable'}</details>
      {!row.current && <button type="button" disabled={busy} className="btn btn-outline" onClick={() => revoke(row)}>Sign out device</button>}
    </article>)}
  </section>;
}

export default function AccountSecurity() {
  const [status, setStatus] = useState(null);
  const [pairing, setPairing] = useState(null);
  const [codes, setCodes] = useState([]);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    authService.factorStatus()
      .then(response => { if (active) setStatus(response.data.data); })
      .catch(() => { if (active) setError('Unable to load account settings.'); });
    return () => { active = false; };
  }, [retry]);

  const cancel = () => {
    setPairing(null);
    setPassword('');
    setCode('');
    setError('');
  };

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const action = status.enabled ? 'disable' : pairing ? 'confirm' : 'setup';
    setBusy(true);
    setError('');
    try {
      const { data: { data } } = await authService.factorAction(action, password, code);
      if (action === 'setup') {
        setPairing(data);
      } else {
        cancel();
        setStatus({ enabled: action === 'confirm', remaining: data.codes?.length || 0 });
        setCodes(data.codes || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update sign-in settings. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="factor-panel">
      <h1 className="page-title"><FiShield /> Two-step sign-in</h1>
      {error && <p role="alert">{error}</p>}
      {!status ? error ? (
        <button className="btn btn-outline" onClick={() => { setError(''); setRetry(n => n + 1); }}>Retry</button>
      ) : <p>Loading settings...</p> : codes.length ? (
        <>
          <h2>Save your recovery codes</h2>
          <p>Two-step sign-in is on. Keep these codes in a secure place separate from your phone. Each works once. You won’t see this list again.</p>
          <ul>{codes.map(value => <li key={value}><code>{value}</code></li>)}</ul>
          <button className="btn btn-primary" onClick={() => setCodes([])}>I saved my codes</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <p>{status.enabled
            ? 'Enabled. You have ' + status.remaining + ' unused recovery codes. To disable verification, enter your password and a fresh code.'
            : 'Add a second step to your next login with an authenticator app. Your current sign-in stays active.'}</p>
          <label className="factor-field">Current password
            <input required type="password" autoComplete="current-password" value={password}
              onChange={e => setPassword(e.target.value)} />
          </label>
          {pairing && <>
            <p>Scan this QR code or enter the setup key in your authenticator app within 10 minutes. Keep the key private.</p>
            <img src={pairing.qr} alt="Authenticator setup QR code" width="240" height="240" />
            <details><summary>Show setup key</summary><code>{pairing.key}</code></details>
          </>}
          {(pairing || status.enabled) && (
            <label className="factor-field">{pairing ? 'Six-digit authenticator code' : 'Authenticator or recovery code'}
              <input required autoComplete="one-time-code" maxLength={32} value={code}
                onChange={e => setCode(e.target.value)} />
            </label>
          )}
          <button className={status.enabled ? 'btn btn-danger' : 'btn btn-primary'} type="submit" disabled={busy}>
            {busy ? 'Working...' : status.enabled ? 'Disable verification' : pairing ? 'Verify and enable' : 'Set up authenticator'}
          </button>
          {pairing && <button className="btn btn-outline" type="button" disabled={busy} onClick={cancel}>Cancel</button>}
        </form>
      )}
      <Sessions />
    </main>
  );
}
