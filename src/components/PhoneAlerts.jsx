import { TIPS } from '../onboarding/content';
import PermissionPrompt from '../onboarding/PermissionPrompt';
import { useEffect, useState } from 'react';
import { Smartphone, BellRing, BellOff, Send, Download, Share, PlusSquare, ShieldAlert, Check, Cloud, CloudOff } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { SEVERITY } from '../engine/alertEngine';
import { isIOS, isStandalone, isSupported, permission, requestPermission, sendTestNotification, sendServerTest, lastPushError } from '../services/notifications';
import { Card, Segmented } from './ui';

function Toggle({ id, label, hint, checked, onChange, disabled }) {
  return (
    <label htmlFor={id} className={`flex items-start justify-between gap-3 py-2 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <span>
        <span className="block text-sm text-fg">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50" />
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/** Captures Chrome/Android's install prompt so we can offer an "Install app" button. */
function useInstallPrompt() {
  const [evt, setEvt] = useState(() => window.__gmpInstallPrompt || null);
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); window.__gmpInstallPrompt = e; setEvt(e); };
    const onInstalled = () => { window.__gmpInstallPrompt = null; setEvt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  return evt;
}

export function notifyStatus(prefs) {
  const perm = permission();
  if (perm === 'unsupported') return { tone: 'muted', label: isIOS() && !isStandalone() ? 'Add to Home Screen first' : 'Not supported here' };
  if (perm === 'denied') return { tone: 'down', label: 'Blocked in browser settings' };
  if (prefs.enabled && perm === 'granted') return { tone: 'up', label: 'On' };
  return { tone: 'muted', label: 'Off' };
}

export default function PhoneAlerts() {
  const { notifyPrefs: prefs, setNotifyPrefs, watchlist, pushState, service, popups, setPopups } = useMarket();
  const closedOk = pushState === 'active';
  const [perm, setPerm] = useState(permission());
  const [msg, setMsg] = useState('');
  const installEvt = useInstallPrompt();
  const ios = isIOS();
  const standalone = isStandalone();
  const supported = isSupported();
  const on = prefs.enabled && perm === 'granted';
  const set = (patch) => setNotifyPrefs((p) => ({ ...p, ...patch }));

  const flash = (text) => { setMsg(text); setTimeout(() => setMsg(''), 4000); };

  // Explain why first; the browser's own prompt only appears after "Turn on alerts".
  const [asking, setAsking] = useState(false);
  const enable = () => {
    if (perm === 'granted') { allow(); return; }
    setAsking(true);
  };
  const allow = async () => {
    setAsking(false);
    const result = await requestPermission();
    setPerm(result);
    if (result === 'granted') {
      set({ enabled: true });
      const ok = await sendTestNotification(prefs);
      flash(ok ? 'Phone alerts are on. A test notification was sent.' : 'Permission granted, but the test notification could not be shown.');
    } else if (result === 'denied') {
      flash('Notifications are blocked. Allow them for this site in your browser settings.');
    }
  };

  const install = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch { /* ignore */ }
    window.__gmpInstallPrompt = null;
  };

  return (
    <Card
      title="Pop-ups & phone alerts"
      info={TIPS.phoneAlerts}
      subtitle="Choose how often alerts interrupt you, here and on your phone"
      icon={Smartphone}
      actions={(
        <span className={`badge ${on ? 'bg-up/15 text-up ring-1 ring-up/30' : 'bg-raised text-muted ring-1 ring-line'}`}>
          {on ? <BellRing size={11} /> : <BellOff size={11} />} {on ? 'On' : 'Off'}
        </span>
      )}
    >
      {asking && <PermissionPrompt onAllow={allow} onLater={() => setAsking(false)} />}
      <div className="space-y-4">
        <div id="popup-settings" className="scroll-mt-24">
          <div className="label">Pop-ups on this screen</div>
          <Segmented
            options={[{ id: 'important', label: 'Important only' }, { id: 'all', label: 'All warnings' }, { id: 'off', label: 'Off' }]}
            value={popups}
            onChange={setPopups}
            className="w-full [&>button]:flex-1"
          />
          <p className="mt-1.5 text-xs text-muted">
            {popups === 'important' && 'Only critical alerts, your own rules, saved routes and warnings for your watchlist. One at a time.'}
            {popups === 'all' && 'Every warning and critical alert, one at a time, at most every 3 minutes.'}
            {popups === 'off' && 'No pop-ups. New alerts still appear in the bell and the alert feed.'}
          </p>
        </div>

        <div className="label !mb-0 border-t border-line pt-3">Phone alerts</div>

        {/* iPhone / iPad: notifications only exist for installed web apps */}
        {ios && !standalone && (
          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm">
            <div className="mb-1.5 font-semibold text-fg">On iPhone or iPad, install the app first</div>
            <ol className="space-y-1 text-xs text-muted">
              <li className="flex items-center gap-1.5">1. Tap <Share size={13} className="text-accent" /> <b className="text-fg">Share</b> in Safari's toolbar.</li>
              <li className="flex items-center gap-1.5">2. Choose <PlusSquare size={13} className="text-accent" /> <b className="text-fg">Add to Home Screen</b>.</li>
              <li>3. Open <b className="text-fg">Market Pulse</b> from your home screen and turn on alerts here.</li>
            </ol>
            <p className="mt-2 text-[11px] text-faint">Requires iOS 16.4 or later.</p>
          </div>
        )}

        {!ios && installEvt && !standalone && (
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-muted">Install Market Pulse on your home screen for app-style alerts.</span>
            <button type="button" className="btn shrink-0 text-xs" onClick={install}><Download size={13} /> Install app</button>
          </div>
        )}

        {/* Main switch */}
        {!supported && !(ios && !standalone) && (
          <p className="text-sm text-muted">This browser doesn't support notifications. Try Chrome, Edge, Firefox or Samsung Internet on Android, or Safari on a Mac.</p>
        )}
        {supported && perm === 'denied' && (
          <div className="flex items-start gap-2 rounded-lg border border-down/30 bg-down/5 p-3 text-xs text-muted">
            <ShieldAlert size={15} className="mt-0.5 shrink-0 text-down" />
            <span>Notifications are blocked for this site. Open your browser's site settings, allow <b className="text-fg">Notifications</b>, then reload this page.</span>
          </div>
        )}
        {supported && perm !== 'denied' && (
          <div className="flex flex-wrap items-center gap-2">
            {!on ? (
              <button type="button" className="btn btn-primary" onClick={enable}><BellRing size={14} /> Turn on phone alerts</button>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => set({ enabled: false })}><BellOff size={14} /> Turn off</button>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    if (closedOk) flash((await sendServerTest(service.server)) ? 'Test sent from the alert server. It should arrive in a few seconds.' : 'The server could not send a test. Try again in a minute.');
                    else flash((await sendTestNotification(prefs)) ? 'Test notification sent.' : 'Could not show a notification.');
                  }}
                >
                  <Send size={14} /> Send test
                </button>
              </>
            )}
          </div>
        )}
        {on && (
          <div className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${closedOk ? 'border-up/30 bg-up/5' : 'border-line bg-raised'}`}>
            {closedOk ? <Cloud size={15} className="mt-0.5 shrink-0 text-up" /> : <CloudOff size={15} className="mt-0.5 shrink-0 text-faint" />}
            <span className="text-muted">
              {closedOk && <><b className="text-fg">Works even when the app is closed.</b> The alert server watches the markets around the clock and pushes alerts to this device.</>}
              {pushState === 'error' && <><b className="text-fg">Closed-app alerts aren't connected right now.</b> You'll still get alerts while the app is open. Reopen the app to retry.{lastPushError && <span className="mt-1 block text-faint">Reason: {lastPushError}</span>}</>}
              {(pushState === 'connecting' || pushState === 'off') && <><b className="text-fg">Connecting closed-app alerts…</b> This usually takes a few seconds.</>}
              {pushState === 'unavailable' && <>Alerts arrive while the app is open or in the background. {lastPushError || 'Closed-app alerts aren’t available in this browser.'}</>}
            </span>
          </div>
        )}
        {msg && <p className="flex items-center gap-1.5 text-xs text-up animate-fadeUp"><Check size={13} /> {msg}</p>}

        {/* Preferences */}
        <div className={on ? '' : 'pointer-events-none opacity-50'} aria-disabled={!on}>
          <div className="label">Notify me about</div>
          <Segmented
            options={[
              { id: 'critical', label: `${SEVERITY.critical.emoji} Critical only` },
              { id: 'warning', label: `${SEVERITY.warning.emoji} Warning +` },
              { id: 'watch', label: `${SEVERITY.watch.emoji} All` },
            ]}
            value={prefs.minSeverity}
            onChange={(v) => set({ minSeverity: v })}
            className="w-full [&>button]:flex-1"
          />
          <div className="mt-2 divide-y divide-line/60">
            <Toggle id="np-watched" label="Watchlist countries only" hint={`${watchlist.countries.length} countries on your watchlist`} checked={prefs.watchedOnly} onChange={(v) => set({ watchedOnly: v })} disabled={!on} />
            <Toggle id="np-custom" label="My custom alert rules" hint="Always notify when one of your rules triggers" checked={prefs.custom} onChange={(v) => set({ custom: v })} disabled={!on} />
            <Toggle id="np-calm" label="Calm mode" hint="At most one notification every 15 minutes. Critical alerts and your own rules always come through." checked={prefs.pace !== 'every'} onChange={(v) => set({ pace: v ? 'calm' : 'every' })} disabled={!on} />
            <Toggle id="np-vibrate" label="Vibrate" hint="On supported Android phones" checked={prefs.vibrate} onChange={(v) => set({ vibrate: v })} disabled={!on} />
          </div>
        </div>

        <p className="text-[11px] leading-snug text-faint">
          Your settings, watchlist and custom rules are saved on this device{closedOk ? ' and on the alert server, which uses them to decide what to send' : ''}. Tapping a notification opens the affected country.
        </p>
      </div>
    </Card>
  );
}
