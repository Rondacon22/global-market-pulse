import { useState } from 'react';
import { Download, KeyRound, Upload, Copy, Check, ExternalLink } from 'lucide-react';
import { postServer } from '../ui';

const BACKUPS_URL = 'https://github.com/Rondacon22/global-market-pulse/actions/workflows/backup.yml';

function save(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const today = () => new Date().toISOString().slice(0, 10);

/** Inbox tab: the backup key, a backup made now, and restoring one. */
export default function InboxBackups({ password, onRestored }) {
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null); // { ok, text }

  const showKey = async () => {
    setBusy('key');
    const r = await postServer('/api/inbox', { password, action: 'backup_key' });
    setBusy('');
    if (r.ok) setKey(r.data.key); else setMsg({ ok: false, text: r.error });
  };
  const downloadNow = async () => {
    setBusy('download');
    const r = await postServer('/api/inbox', { password, action: 'backup_download' });
    setBusy('');
    if (r.ok) save(`global-market-pulse-backup-${today()}.json`, JSON.stringify(r.data.backup), 'application/json');
    else setMsg({ ok: false, text: r.error });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(key); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the key is shown on screen */ }
  };

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-2xl bg-mist p-6 ring-1 ring-stone">
        <h2 className="font-semibold text-ink">Automatic weekly backups</h2>
        <p className="s-body mt-2">
          Every Monday, a copy of your messages, newsletter sign-ups, user accounts and their saved settings is made automatically and
          kept on GitHub for 90 days. Each copy is locked with your <strong>backup key</strong>: nobody can read it without the key, so keep the key somewhere safe.
        </p>
        <a href={BACKUPS_URL} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-link hover:underline">
          See the weekly backups on GitHub <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>

      <div className="rounded-2xl p-6 ring-1 ring-stone">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><KeyRound size={18} aria-hidden="true" /> Your backup key</h2>
        <p className="s-body mt-2">You only need it to restore a backup. Save it once, for example in a password manager or on paper.</p>
        {key ? (
          <>
            <code className="mt-4 block break-all rounded-lg bg-mist p-3 text-sm text-ink">{key}</code>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={copy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? 'Copied' : 'Copy'}</button>
              <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => save('global-market-pulse-backup-key.txt', `Global Market Pulse backup key\n\n${key}\n\nYou need this key to restore a backup in your inbox (Backups tab).\n`, 'text/plain')}><Download size={16} aria-hidden="true" /> Download</button>
            </div>
          </>
        ) : (
          <button type="button" className="s-btn s-btn-ghost s-btn-sm mt-4" onClick={showKey} disabled={busy === 'key'}>{busy === 'key' ? 'Loading…' : 'Show backup key'}</button>
        )}
      </div>

      <div className="rounded-2xl p-6 ring-1 ring-stone">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Download size={18} aria-hidden="true" /> Make a backup now</h2>
        <p className="s-body mt-2">Saves a locked backup file to this device, in addition to the weekly copies.</p>
        <button type="button" className="s-btn s-btn-ghost s-btn-sm mt-4" onClick={downloadNow} disabled={busy === 'download'}>{busy === 'download' ? 'Preparing…' : 'Download a backup'}</button>
      </div>

      <RestoreForm password={password} onRestored={onRestored} />
      {msg && <p role="alert" className={`text-sm ${msg.ok ? 'text-ink' : 'text-[#B91C1C]'}`}>{msg.text}</p>}
    </div>
  );
}

const NAMES = { messages: 'messages', newsletter: 'newsletter sign-ups', users: 'accounts', subs: 'alert subscriptions' };

/** Restore a backup file. Also used on the locked screen when the inbox has no password yet. */
export function RestoreForm({ password = '', onRestored }) {
  const [file, setFile] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (!file) { setMsg({ ok: false, text: 'Choose a backup file first.' }); return; }
    if (!key.trim()) { setMsg({ ok: false, text: 'Enter your backup key.' }); return; }
    let backup;
    try { backup = JSON.parse(await file.text()); } catch { setMsg({ ok: false, text: 'This file is not a backup file. If you downloaded it from GitHub, unzip it first and choose the .json file inside.' }); return; }
    if (!window.confirm('Restoring replaces everything saved now (messages, sign-ups, accounts, the inbox password) with what is in the backup. Continue?')) return;
    setBusy(true);
    const r = await postServer('/api/inbox', { password, action: 'restore', backup, key: key.trim() });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    const summary = Object.entries(NAMES).filter(([t]) => t in r.data.counts).map(([t, label]) => `${r.data.counts[t]} ${label}`).join(', ');
    setMsg({ ok: true, text: `Restored: ${summary}. The inbox password is now the one from the backup.` });
    onRestored?.();
  };

  return (
    <form onSubmit={submit} className="rounded-2xl p-6 ring-1 ring-stone" noValidate>
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Upload size={18} aria-hidden="true" /> Restore from a backup</h2>
      <p className="s-body mt-2">Only needed if something went wrong. Files from GitHub come as a .zip: unzip it and choose the .json file inside.</p>
      <label htmlFor="restore-file" className="s-label mt-4">Backup file</label>
      <input id="restore-file" type="file" accept=".json,application/json" className="s-input" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <label htmlFor="restore-key" className="s-label mt-4">Backup key</label>
      <input id="restore-key" type="text" className="s-input font-mono" autoComplete="off" spellCheck="false" value={key} onChange={(e) => setKey(e.target.value)} />
      {msg && <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${msg.ok ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#FEF2F2] text-[#7F1D1D]'}`}>{msg.text}</p>}
      <button type="submit" className="s-btn s-btn-primary mt-4" disabled={busy}>{busy ? 'Restoring…' : 'Restore'}</button>
    </form>
  );
}
