import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, UserRound, Eye, EyeOff, Copy, Check, RefreshCw, CloudOff, LogOut, KeyRound, Trash2, ShieldCheck, Download } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { timeAgo } from '../utils/format';

const SYNCED = ['Watchlist', 'Your custom alerts', 'Saved routes', 'Alert preferences', 'Theme and colours'];

function Field({ label, id, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-fg">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-[11px] font-medium text-down" role="alert">{error}</p>}
    </div>
  );
}

function Password({ id, value, onChange, autoComplete, error, describedBy }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        className="input h-11 w-full pr-11"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : describedBy}
        required
      />
      <button type="button" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-fg" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

/** Shows a recovery code once, with copy and download, and asks the person to confirm they kept it. */
function RecoveryCode({ code, username, onDone }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: the code is selectable */ }
  };
  const download = () => {
    const text = `Global Market Pulse recovery code\n\nUsername: ${username}\nRecovery code: ${code}\n\nUse it to set a new password if you forget yours. It works once; you get a new one after using it.\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'global-market-pulse-recovery-code.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-up/15 text-up"><ShieldCheck size={24} aria-hidden="true" /></span>
      <h2 id="acct-title" className="mt-3 text-lg font-bold">Save your recovery code</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        If you forget your password, this code lets you set a new one. There’s no email reset, so keep it somewhere safe, like a password manager or a note.
        You won’t see it again.
      </p>
      <p className="num mt-4 select-all rounded-xl border border-line bg-raised px-4 py-3 text-center text-xl font-bold tracking-wider text-fg">{code}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn h-10" onClick={copy}>{copied ? <><Check size={15} className="text-up" /> Copied</> : <><Copy size={15} /> Copy</>}</button>
        <button type="button" className="btn h-10" onClick={download}><Download size={15} /> Download</button>
      </div>
      <button type="button" className="btn btn-primary mt-4 h-11 w-full" onClick={onDone}>I’ve saved it</button>
    </div>
  );
}

function SignedOut({ account, onRecoveryCode }) {
  const [mode, setMode] = useState('signin'); // signin | signup | recover
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { text, field }
  useEffect(() => { setError(null); }, [mode]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') await account.signIn(username, password);
      else if (mode === 'signup') onRecoveryCode(await account.signUp(username, password), username);
      else onRecoveryCode(await account.recover(username, code, password), username);
    } catch (err) {
      setError({ text: err.message, field: err.field });
    } finally {
      setBusy(false);
    }
  };
  const fieldErr = (f) => (error?.field === f ? error.text : null);
  const titles = { signin: 'Sign in', signup: 'Create an account', recover: 'Forgot your password?' };

  return (
    <form onSubmit={submit} noValidate>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent"><UserRound size={24} aria-hidden="true" /></span>
      <h2 id="acct-title" className="mt-3 text-lg font-bold">{titles[mode]}</h2>
      {mode !== 'recover' ? (
        <>
          <p className="mt-1 text-sm leading-relaxed text-muted">Use the same account on your phone and computer and these stay the same everywhere:</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-fg">
            {SYNCED.map((t) => <li key={t} className="flex items-center gap-1.5"><Check size={13} className="shrink-0 text-up" aria-hidden="true" />{t}</li>)}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1" role="tablist" aria-label="Sign in or create an account">
            {[['signin', 'Sign in'], ['signup', 'Create account']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)} className={`h-9 rounded-lg text-sm font-semibold ${mode === id ? 'bg-panel text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg'}`}>{label}</button>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm leading-relaxed text-muted">Enter your username and the recovery code you saved when you created the account, then choose a new password.</p>
      )}

      <div className="mt-4 space-y-3">
        <Field label="Username" id="acct-user" error={fieldErr('username')} hint={mode === 'signup' ? '3–30 letters or numbers. No email needed.' : null}>
          <input
            id="acct-user"
            className="input h-11 w-full"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(fieldErr('username'))}
            aria-describedby={fieldErr('username') ? 'acct-user-err' : undefined}
            required
            data-autofocus
          />
        </Field>
        {mode === 'recover' && (
          <Field label="Recovery code" id="acct-code">
            <input id="acct-code" className="input num h-11 w-full uppercase tracking-wider" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" required />
          </Field>
        )}
        <Field label={mode === 'recover' ? 'New password' : 'Password'} id="acct-pass" error={fieldErr('password')} hint={mode !== 'signin' ? 'At least 8 characters.' : null}>
          <Password id="acct-pass" value={password} onChange={setPassword} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} error={fieldErr('password')} />
        </Field>
      </div>

      {error && !error.field && <p className="mt-3 rounded-lg bg-down/10 px-3 py-2 text-xs font-medium text-down" role="alert">{error.text}</p>}

      <button type="submit" className="btn btn-primary mt-4 h-11 w-full" disabled={busy || !username || !password || (mode === 'recover' && !code)}>
        {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Set new password'}
      </button>
      <div className="mt-3 text-center text-xs">
        {mode === 'signin' && <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setMode('recover')}>Forgot your password?</button>}
        {mode === 'recover' && <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setMode('signin')}>Back to sign in</button>}
      </div>
      {mode === 'signup' && <p className="mt-3 text-[11px] leading-relaxed text-muted">We store your username, a scrambled (hashed) password and the items listed above. Nothing else, and no tracking. By creating an account you agree to the{' '}<a href={`${import.meta.env.BASE_URL}terms/`} target="_blank" rel="noreferrer" className="font-semibold text-accent hover:underline">terms</a> and{' '}<a href={`${import.meta.env.BASE_URL}privacy/`} target="_blank" rel="noreferrer" className="font-semibold text-accent hover:underline">privacy policy</a>.</p>}
    </form>
  );
}

function SignedIn({ account }) {
  const [panel, setPanel] = useState(null); // null | 'password' | 'delete'
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState('');
  const open = (p) => { setPanel((x) => (x === p ? null : p)); setError(null); setDone(''); setCurrent(''); setNext(''); };

  const status = {
    saved: { icon: Check, tone: 'text-up', text: `Saved to your account${account.syncedAt ? ` · ${Date.now() - account.syncedAt < 10000 ? 'just now' : timeAgo(account.syncedAt)}` : ''}` },
    syncing: { icon: RefreshCw, tone: 'text-muted', text: 'Saving…' },
    offline: { icon: CloudOff, tone: 'text-warn', text: 'Offline. Changes are kept here and saved when you’re back online.' },
    error: { icon: CloudOff, tone: 'text-down', text: account.message || 'Couldn’t save just now.' },
  }[account.status] || { icon: RefreshCw, tone: 'text-muted', text: 'Connecting…' };

  const run = async (fn, okText) => {
    setBusy(true);
    setError(null);
    try { await fn(); if (okText) { setDone(okText); setPanel(null); } } catch (err) { setError({ text: err.message, field: err.field }); } finally { setBusy(false); }
  };

  return (
    <div>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-lg font-bold uppercase text-accent" aria-hidden="true">{account.username.slice(0, 1)}</span>
      <h2 id="acct-title" className="mt-3 text-lg font-bold">Signed in as {account.username}</h2>
      <p className={`mt-1 flex items-start gap-1.5 text-sm ${status.tone}`} role="status">
        <status.icon size={15} className={`mt-0.5 shrink-0 ${account.status === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />{status.text}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted">Your watchlist, custom alerts, saved routes, alert preferences and theme are kept in step on every device where you sign in. Phone notifications are switched on separately on each device.</p>
      {done && <p className="mt-3 rounded-lg bg-up/10 px-3 py-2 text-xs font-medium text-up" role="status">{done}</p>}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="btn h-10" onClick={() => account.syncNow()}><RefreshCw size={15} /> Sync now</button>
        <button type="button" className="btn h-10" onClick={() => account.signOut()}><LogOut size={15} /> Sign out</button>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <button type="button" className="flex w-full items-center gap-2 py-2 text-left text-sm font-semibold text-fg" aria-expanded={panel === 'password'} onClick={() => open('password')}>
          <KeyRound size={15} className="text-muted" aria-hidden="true" /> Change password
        </button>
        {panel === 'password' && (
          <form className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); run(() => account.changePassword(current, next), 'Password changed. Other devices have been signed out.'); }}>
            <Field label="Current password" id="acct-cur" error={error?.field === 'current' ? error.text : null}>
              <Password id="acct-cur" value={current} onChange={setCurrent} autoComplete="current-password" error={error?.field === 'current'} />
            </Field>
            <Field label="New password" id="acct-new" error={error?.field === 'password' ? error.text : null} hint="At least 8 characters.">
              <Password id="acct-new" value={next} onChange={setNext} autoComplete="new-password" error={error?.field === 'password'} />
            </Field>
            {error && !error.field && <p className="text-xs font-medium text-down" role="alert">{error.text}</p>}
            <button type="submit" className="btn btn-primary h-10 w-full" disabled={busy || !current || !next}>{busy ? 'Please wait…' : 'Change password'}</button>
          </form>
        )}
        <button type="button" className="flex w-full items-center gap-2 py-2 text-left text-sm font-semibold text-down" aria-expanded={panel === 'delete'} onClick={() => open('delete')}>
          <Trash2 size={15} aria-hidden="true" /> Delete account
        </button>
        {panel === 'delete' && (
          <form className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); run(() => account.deleteAccount(next)); }}>
            <p className="text-xs leading-relaxed text-muted">This permanently deletes your account and everything saved in it. This device keeps its own copy of your watchlist and settings.</p>
            <Field label="Enter your password to confirm" id="acct-del" error={error?.field === 'password' ? error.text : null}>
              <Password id="acct-del" value={next} onChange={setNext} autoComplete="current-password" error={error?.field === 'password'} />
            </Field>
            {error && !error.field && <p className="text-xs font-medium text-down" role="alert">{error.text}</p>}
            <button type="submit" className="btn h-10 w-full border-down/60 text-down hover:bg-down/10" disabled={busy || !next}>{busy ? 'Please wait…' : 'Delete my account'}</button>
          </form>
        )}
      </div>
    </div>
  );
}

/** Account window: sign in, create an account, recover, or manage the signed-in account. */
export default function AccountDialog({ onClose }) {
  const { account } = useMarket();
  const box = useRef(null);
  const [recovery, setRecovery] = useState(null); // { code, username } shown right after sign-up / recovery

  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector('[data-autofocus]')?.focus() || box.current?.querySelector('button, input')?.focus();
    return () => prev?.focus?.();
  }, []);
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!recovery) onClose(); }
    if (e.key === 'Tab') {
      const f = [...box.current.querySelectorAll('button:not([disabled]), input, a[href]')];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };

  // Rendered at the top of the page: the header's blur effect would otherwise trap a full-screen window inside it.
  return createPortal(
    <div className="fixed inset-0 z-[2500] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && !recovery) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="acct-title" onKeyDown={onKey} className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-panel p-6 pb-[max(24px,env(safe-area-inset-bottom))] text-fg shadow-2xl sm:max-w-md sm:rounded-2xl">
        {!recovery && (
          <button type="button" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-fg" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        )}
        {!account.available ? (
          <p id="acct-title" className="text-sm text-muted">Accounts need the alert server, which isn’t set up for this copy of the site.</p>
        ) : recovery ? (
          <RecoveryCode code={recovery.code} username={recovery.username} onDone={() => setRecovery(null)} />
        ) : account.username ? (
          <SignedIn account={account} />
        ) : (
          <>
            {account.message && <p className="mb-3 rounded-lg bg-warn/10 px-3 py-2 text-xs font-medium text-fg" role="status">{account.message}</p>}
            <SignedOut account={account} onRecoveryCode={(code, username) => setRecovery({ code, username: username.trim().toLowerCase() })} />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
