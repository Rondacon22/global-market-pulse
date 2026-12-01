import { useEffect, useState } from 'react';
import { Lock, Trash2, Mail, RefreshCw, LogOut } from 'lucide-react';
import { postServer } from '../ui';
import { DATA_CONFIG } from '../../services/config';
import InboxWhatsApp from './InboxWhatsApp';

/** Private page for the site owner: contact messages and newsletter sign-ups. */
export default function Inbox() {
  const [claimed, setClaimed] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('messages');

  useEffect(() => {
    if (!DATA_CONFIG.alertServer) { setClaimed(false); setError('The message service is not connected on this copy of the site.'); return; }
    fetch(`${DATA_CONFIG.alertServer}/api/inbox`).then((r) => r.json()).then((d) => setClaimed(Boolean(d.claimed))).catch(() => setError('Could not reach the server.'));
  }, []);

  const call = async (action, extra = {}) => {
    setBusy(true);
    setError('');
    const r = await postServer('/api/inbox', { password, action, ...extra });
    setBusy(false);
    if (r.ok) { setData(r.data); setClaimed(true); } else setError(r.error);
  };

  const submit = (e) => {
    e.preventDefault();
    if (!claimed) {
      if (password.length < 10) { setError('Choose a password of at least 10 characters.'); return; }
      if (password !== confirm) { setError('The two passwords do not match.'); return; }
      call('claim');
    } else call('list');
  };

  if (!data) {
    return (
      <section className="s-section bg-mist">
        <div className="s-container">
          <form onSubmit={submit} className="mx-auto max-w-md rounded-2xl bg-white p-8 ring-1 ring-stone" noValidate>
            <Lock size={28} className="text-link" aria-hidden="true" />
            <h1 className="s-h3 mt-4 text-ink">{claimed === false ? 'Set your inbox password' : 'Inbox'}</h1>
            <p className="s-body mt-2">
              {claimed === false
                ? 'No password has been set yet. Choose one now; it protects the contact messages and newsletter list. Keep it safe: it cannot be recovered.'
                : 'Contact messages and newsletter sign-ups. Enter your password to continue.'}
            </p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-[#FEF2F2] p-3 text-sm text-[#7F1D1D]">{error}</p>}
            <label htmlFor="pw" className="s-label mt-6">Password</label>
            <input id="pw" type="password" className="s-input" autoComplete={claimed === false ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            {claimed === false && (
              <>
                <label htmlFor="pw2" className="s-label mt-4">Confirm password</label>
                <input id="pw2" type="password" className="s-input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </>
            )}
            <button type="submit" className="s-btn s-btn-primary mt-6 w-full" disabled={busy || claimed === null}>{busy ? 'Checking…' : claimed === false ? 'Set password and open' : 'Open inbox'}</button>
          </form>
        </div>
      </section>
    );
  }

  const fmt = (t) => new Date(t).toLocaleString();
  return (
    <section className="s-section bg-white">
      <div className="s-container">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="s-h2 text-ink">Inbox</h1>
          <div className="flex gap-2">
            <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => call('list')} disabled={busy}><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
            <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => { setData(null); setPassword(''); }}><LogOut size={16} aria-hidden="true" /> Lock</button>
          </div>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-[#B91C1C]">{error}</p>}
        <div role="tablist" aria-label="Inbox sections" className="mt-8 flex gap-2 border-b border-stone">
          {[['messages', `Messages (${data.messages.length})`], ['subscribers', `Newsletter (${data.subscribers.length})`], ['whatsapp', `WhatsApp${data.whatsapp?.threads?.some((t) => t.withPerson) ? ' •' : ''}`]].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px border-b-2 px-4 py-3 text-[15px] font-semibold ${tab === id ? 'border-navy text-ink' : 'border-transparent text-slate hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        {tab === 'whatsapp' ? <InboxWhatsApp wa={data.whatsapp} busy={busy} call={call} /> : tab === 'messages' ? (
          <ul className="mt-6 space-y-4">
            {data.messages.length === 0 && <li className="s-body">No messages yet.</li>}
            {data.messages.map((m) => (
              <li key={m.id} className="rounded-2xl p-6 ring-1 ring-stone">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="font-semibold text-ink">{m.name} <span className="font-normal text-slate">· {m.topic}</span></div>
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}`)}`} className="s-link text-sm">{m.email}</a>
                    <div className="mt-1 text-sm text-slate">{fmt(m.created)}</div>
                  </div>
                  <div className="flex gap-2">
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}`)}`} className="s-btn s-btn-ghost s-btn-sm"><Mail size={16} aria-hidden="true" /> Reply</a>
                    <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => { if (window.confirm('Delete this message?')) call('delete', { id: m.id }); }}><Trash2 size={16} aria-hidden="true" /> Delete</button>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-ink">{m.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-6 divide-y divide-stone rounded-2xl ring-1 ring-stone">
            {data.subscribers.length === 0 && <li className="s-body p-6">No sign-ups yet.</li>}
            {data.subscribers.map((s) => (
              <li key={s.email} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <span className="text-ink">{s.email} <span className="text-sm text-slate">· {fmt(s.created)}</span></span>
                <button type="button" className="text-sm font-semibold text-[#B91C1C] hover:underline" onClick={() => call('unsubscribe', { email: s.email })}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
