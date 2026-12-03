import { useEffect, useState } from 'react';
import { BellRing, BellOff, Send } from 'lucide-react';
import { b64urlToBytes, isIOS, isStandalone, isSupported } from '../../services/notifications';

const setOwnerFlag = (on) => {
  try { if (on) localStorage.setItem('gmp:ownerAlerts', '1'); else localStorage.removeItem('gmp:ownerAlerts'); } catch { /* private mode */ }
};

async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 4000))]);
  return reg?.pushManager ? reg.pushManager.getSubscription().catch(() => null) : null;
}

/**
 * "Notify me on this device": the site owner gets a notification the moment someone
 * sends a contact message. Uses the same free Web Push as the dashboard's phone alerts.
 */
export default function InboxAlerts({ notify, busy, call }) {
  const [endpoint, setEndpoint] = useState(undefined); // undefined = checking
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { currentSubscription().then((s) => setEndpoint(s?.endpoint || null)); }, [notify?.devices?.length]);
  const on = Boolean(endpoint && notify?.devices?.includes(endpoint));
  const devices = notify?.devices?.length || 0;
  useEffect(() => { if (endpoint !== undefined) setOwnerFlag(on); }, [on, endpoint]);
  useEffect(() => {
    if (notify?.tested == null) return;
    setNote(notify.tested > 0 ? 'Test sent. It should appear on this device in a few seconds.' : 'The test could not be delivered. Try turning notifications off and on again.');
  }, [notify]);

  const needsInstall = isIOS() && !isStandalone();
  const blocked = isSupported() && Notification.permission === 'denied';

  const turnOn = async () => {
    setNote('');
    setWorking(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') { setNote('Notifications were not allowed. Allow them for this site in your browser settings, then try again.'); return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(notify.vapidPublicKey) });
      setOwnerFlag(true);
      setEndpoint(sub.endpoint);
      await call('notify_on', { subscription: sub.toJSON() });
      setNote('Done. You’ll get a notification on this device whenever someone sends a message.');
    } catch {
      setNote('This browser could not turn on notifications. Try Chrome on Android or a computer.');
    } finally {
      setWorking(false);
    }
  };
  const turnOff = async () => {
    setNote('');
    setOwnerFlag(false);
    await call('notify_off', { endpoint });
  };

  let body;
  if (!isSupported() && !needsInstall) body = <p className="s-body">This browser can’t show notifications. Open this page in Chrome on Android, or on a computer.</p>;
  else if (needsInstall) body = <p className="s-body">On iPhone, first add this site to your Home Screen (Share → Add to Home Screen), open it from there, and come back to this inbox.</p>;
  else if (blocked) body = <p className="s-body">Notifications are blocked for this site. Allow them in your browser’s site settings, then reload this page.</p>;
  else {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        {on ? (
          <>
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#15803D]"><BellRing size={18} aria-hidden="true" /> On for this device</span>
            <button type="button" className="s-btn s-btn-ghost s-btn-sm" disabled={busy} onClick={() => { setNote(''); call('notify_test', { endpoint }); }}><Send size={16} aria-hidden="true" /> Send a test</button>
            <button type="button" className="s-btn s-btn-ghost s-btn-sm" disabled={busy} onClick={turnOff}><BellOff size={16} aria-hidden="true" /> Turn off here</button>
          </>
        ) : (
          <button type="button" className="s-btn s-btn-primary s-btn-sm" disabled={busy || working || endpoint === undefined || !notify?.vapidPublicKey} onClick={turnOn}>
            <BellRing size={16} aria-hidden="true" /> {working ? 'Turning on…' : 'Notify me on this device'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-8 rounded-2xl bg-mist p-6 ring-1 ring-stone">
      <h2 className="font-semibold text-ink">Instant alerts for new messages</h2>
      <p className="s-body mt-1 mb-4">Get a notification on your phone or computer the moment someone sends a message, even when this page is closed.{devices > 0 ? ` Turned on for ${devices} device${devices > 1 ? 's' : ''}.` : ''}</p>
      {body}
      {note && <p role="status" className="mt-3 text-sm text-slate">{note}</p>}
    </div>
  );
}
