import { useEffect, useState } from 'react';
import { useLanguage } from '../../utils/language';
import api from '../../services/api';

const supported = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;

export default function BrowserAlerts() {
  const { t } = useLanguage();
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!supported) return;
    let active = true;
    api.get('/notifications/browser').then(({ data }) => {
      if (active) setConfig(data);
    }).catch(() => { if (active) setNotice('Browser alert settings unavailable.'); });
    return () => { active = false; };
  }, []);

  async function toggle() {
    setBusy(true);
    setNotice('');
    try {
      if (!config.registered && await Notification.requestPermission() !== 'granted') {
        setNotice('Allow notifications in your browser settings to enable alerts.');
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw new Error('Service worker unavailable');
      const previous = await registration.pushManager.getSubscription();
      if (config.registered) {
        await api.delete('/notifications/browser');
        setConfig({ ...config, registered: false });
        await previous?.unsubscribe();
      } else {
        if (previous) await previous.unsubscribe();
        const key = config.publicKey.replaceAll('-', '+').replaceAll('_', '/');
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: Uint8Array.from(atob(key), c => c.charCodeAt(0)),
        });
        try {
          await api.post('/notifications/browser', subscription.toJSON());
          setConfig({ ...config, registered: true });
        } catch (error) {
          await subscription.unsubscribe();
          throw error;
        }
      }
    } catch {
      setNotice('Could not update alerts. Check browser settings and try again.');
    } finally { setBusy(false); }
  }
  if (!supported || (!config?.publicKey && !config?.registered && !notice)) return null;
  return <div>
    {config && <button type="button" disabled={busy} className="btn btn-secondary btn-sm" onClick={toggle}>
      {t(config.registered ? 'Disable alerts' : 'Enable alerts')}
    </button>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}