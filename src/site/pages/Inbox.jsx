import { useEffect, useState } from 'react';
import { Lock, Trash2, Mail, RefreshCw, LogOut } from 'lucide-react';
import { postServer } from '../ui';
import { DATA_CONFIG } from '../../services/config';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { formatPhone } from '../../utils/phone';
import InboxAlerts from './InboxAlerts';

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
        <InboxAlerts notify={data.notify} busy={busy} call={call} />
        <div role="tablist" aria-label="Inbox sections" className="mt-8 flex gap-2 border-b border-stone">
          {[['messages', `Messages (${data.messages.length})`], ['subscribers', `Newsletter (${data.subscribers.length})`]].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px border-b-2 px-4 py-3 text-[15px] font-semibold ${tab === id ? 'border-navy text-ink' : 'border-transparent text-slate hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        {tab === 'messages' ? (
          <ul className="mt-6 space-y-4">
            {data.messages.length === 0 && <li className="s-body">No messages yet.</li>}
            {data.messages.map((m) => {
              const viaWa = m.contactMethod === 'whatsapp';
              const mail = m.email && `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}`)}`;
              // Plain click-to-chat link: staff reply from their own WhatsApp, no API involved.
              const wa = m.phone && `https://wa.me/${m.phone}?text=${encodeURIComponent(`Hi ${m.name.split(' ')[0]}, this is Global Market Pulse replying to your message about “${m.topic}”.`)}`;
              const pref = <span className="ml-1.5 rounded-full bg-[#F0F9FF] px-2 py-0.5 text-xs font-semibold text-link ring-1 ring-link/30">Preferred</span>;
              return (
              <li key={m.id} className="rounded-2xl p-6 ring-1 ring-stone">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="font-semibold text-ink">{m.name} <span className="font-normal text-slate">· {m.topic}</span></div>
                    <div className="mt-1 text-sm text-slate">{fmt(m.created)}</div>
                    <dl className="mt-3 space-y-1.5 text-sm">
                      <div className="flex flex-wrap items-center gap-x-2"><dt className="w-20 text-slate">Contact by</dt><dd className="font-semibold text-ink">{viaWa ? 'WhatsApp' : 'Email'}</dd></div>
                      {m.email && <div className="flex flex-wrap items-center gap-x-2"><dt className="w-20 text-slate">Email</dt><dd><a href={mail} className="s-link">{m.email}</a>{!viaWa && pref}</dd></div>}
                      {m.phone && <div className="flex flex-wrap items-center gap-x-2"><dt className="w-20 text-slate">WhatsApp</dt><dd><a href={wa} target="_blank" rel="noopener noreferrer" className="s-link">{formatPhone(m.phone)}</a>{viaWa && pref}</dd></div>}
                    </dl>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`s-btn s-btn-sm ${viaWa ? 's-btn-primary' : 's-btn-ghost'}`}><WhatsAppIcon size={16} /> Chat on WhatsApp</a>}
                    {mail && <a href={mail} className={`s-btn s-btn-sm ${viaWa ? 's-btn-ghost' : 's-btn-primary'}`}><Mail size={16} aria-hidden="true" /> Reply by email</a>}
                    <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => { if (window.confirm('Delete this message?')) call('delete', { id: m.id }); }}><Trash2 size={16} aria-hidden="true" /> Delete</button>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-ink">{m.body}</p>
              </li>
              );
            })}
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
