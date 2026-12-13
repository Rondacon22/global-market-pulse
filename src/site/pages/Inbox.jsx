import { useEffect, useState } from 'react';
import { Lock, Trash2, Mail, RefreshCw, LogOut, Search, Download, AlertTriangle } from 'lucide-react';
import { postServer } from '../ui';
import { DATA_CONFIG } from '../../services/config';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { formatPhone } from '../../utils/phone';
import InboxAlerts from './InboxAlerts';
import InboxBackups, { RestoreForm } from './InboxBackups';

/** Private page for the site owner: contact messages and newsletter sign-ups. */
export default function Inbox() {
  const [claimed, setClaimed] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('messages');
  const [show, setShow] = useState('open'); // 'open' (new + replied) | 'new' | 'replied' | 'done' | 'all'
  const [q, setQ] = useState('');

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
          {claimed === false && DATA_CONFIG.alertServer && (
            <details className="mx-auto mt-6 max-w-md">
              <summary className="cursor-pointer text-sm font-semibold text-link">Lost your data? Restore a backup instead</summary>
              <div className="mt-4 bg-white"><RestoreForm onRestored={() => { setClaimed(true); setConfirm(''); setPassword(''); }} /></div>
            </details>
          )}
        </div>
      </section>
    );
  }

  const fmt = (t) => new Date(t).toLocaleString();
  const messages = data.messages;
  const counts = { new: 0, replied: 0, done: 0 };
  messages.forEach((m) => { counts[m.status] = (counts[m.status] || 0) + 1; });
  const needle = q.trim().toLowerCase();
  const visible = messages.filter((m) => (show === 'all' || (show === 'open' ? m.status !== 'done' : m.status === show))
    && (!needle || [m.name, m.email, m.phone, m.topic, m.body].some((v) => String(v || '').toLowerCase().includes(needle))));
  const problems = data.problems || [];
  // Replying from here marks a new message as replied.
  const replied = (m) => { if (m.status === 'new') call('status', { id: m.id, status: 'replied' }); };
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
        <div role="tablist" aria-label="Inbox sections" className="mt-8 flex gap-2 overflow-x-auto whitespace-nowrap border-b border-stone">
          {[['messages', `Messages (${counts.new} new)`], ['subscribers', `Newsletter (${data.subscribers.length})`], ['problems', `Problems (${problems.length})`], ['backups', 'Backups']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px border-b-2 px-4 py-3 text-[15px] font-semibold ${tab === id ? 'border-navy text-ink' : 'border-transparent text-slate hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        {tab === 'messages' && (
          <>
          <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Show messages">
              {[['open', `To do (${counts.new + counts.replied})`], ['new', `New (${counts.new})`], ['replied', `Replied (${counts.replied})`], ['done', `Done (${counts.done})`], ['all', `All (${messages.length})`]].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)} className={`h-10 rounded-full px-4 text-sm font-semibold ring-1 ${show === id ? 'bg-navy text-white ring-navy' : 'bg-white text-slate ring-stone hover:text-ink'}`}>{label}</button>
              ))}
            </div>
            <div className="flex flex-1 gap-2 lg:justify-end">
              <label className="relative flex-1 lg:max-w-xs">
                <span className="sr-only">Search messages</span>
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate" aria-hidden="true" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, number or text" className="s-input h-10 pl-9 text-sm" />
              </label>
              <button type="button" className="s-btn s-btn-ghost s-btn-sm shrink-0" onClick={() => downloadCsv('messages', visible.map((m) => ({ date: new Date(m.created).toISOString(), status: m.status, name: m.name, contact_by: m.contactMethod, email: m.email, whatsapp: m.phone ? `wa.me/${m.phone}` : '', topic: m.topic, message: m.body })))} disabled={!visible.length}>
                <Download size={16} aria-hidden="true" /> Download
              </button>
            </div>
          </div>
          <ul className="mt-6 space-y-4">
            {visible.length === 0 && <li className="s-body">{messages.length ? 'No messages match.' : 'No messages yet.'}</li>}
            {visible.map((m) => {              const viaWa = m.contactMethod === 'whatsapp';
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
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => replied(m)} className={`s-btn s-btn-sm ${viaWa ? 's-btn-primary' : 's-btn-ghost'}`}><WhatsAppIcon size={16} /> Chat on WhatsApp</a>}
                    {mail && <a href={mail} onClick={() => replied(m)} className={`s-btn s-btn-sm ${viaWa ? 's-btn-ghost' : 's-btn-primary'}`}><Mail size={16} aria-hidden="true" /> Reply by email</a>}
                    <label className="sr-only" htmlFor={`st-${m.id}`}>Status</label>
                    <select id={`st-${m.id}`} value={m.status} onChange={(e) => call('status', { id: m.id, status: e.target.value })} className={`s-input h-10 w-auto py-0 pr-8 text-sm font-semibold ${m.status === 'new' ? 'text-link' : m.status === 'done' ? 'text-slate' : 'text-ink'}`}>
                      <option value="new">New</option>
                      <option value="replied">Replied</option>
                      <option value="done">Done</option>
                    </select>
                    <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => { if (window.confirm('Delete this message?')) call('delete', { id: m.id }); }}><Trash2 size={16} aria-hidden="true" /> Delete</button>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-ink">{m.body}</p>
              </li>
              );
            })}
          </ul>
          </>
        )}
        {tab === 'subscribers' && (
          <>
          <div className="mt-6 flex justify-end">
            <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => downloadCsv('newsletter', data.subscribers.map((x) => ({ email: x.email, signed_up: new Date(x.created).toISOString() })))} disabled={!data.subscribers.length}><Download size={16} aria-hidden="true" /> Download</button>
          </div>
          <ul className="mt-4 divide-y divide-stone rounded-2xl ring-1 ring-stone">
            {data.subscribers.length === 0 && <li className="s-body p-6">No sign-ups yet.</li>}
            {data.subscribers.map((s) => (
              <li key={s.email} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <span className="text-ink">{s.email} <span className="text-sm text-slate">· {fmt(s.created)}</span></span>
                <button type="button" className="text-sm font-semibold text-[#B91C1C] hover:underline" onClick={() => call('unsubscribe', { email: s.email })}>Remove</button>
              </li>
            ))}
          </ul>
          </>
        )}
        {tab === 'backups' && <InboxBackups password={password} />}
        {tab === 'problems' && (
          <div className="mt-6">
            <p className="s-body">Errors that visitors’ browsers ran into, sent automatically. No personal details are included. The same problem is counted, not repeated.</p>
            {problems.length === 0 ? <p className="mt-6 rounded-2xl bg-mist p-6 text-ink ring-1 ring-stone">No problems reported. 🎉</p> : (
              <>
                <div className="mt-4 flex justify-end"><button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => { if (window.confirm('Clear all problem reports?')) call('problems_clear'); }}>Clear all</button></div>
                <ul className="mt-4 space-y-4">
                  {problems.map((x) => (
                    <li key={x.sig} className="rounded-2xl p-6 ring-1 ring-stone">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-2 font-semibold text-ink"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#B45309]" aria-hidden="true" /><span className="break-words">{x.message}</span></div>
                          <div className="mt-1 text-sm text-slate">{x.count} {x.count === 1 ? 'time' : 'times'} · last {fmt(x.last)} · first {fmt(x.first)} · {x.page} · {x.browser}</div>
                        </div>
                        <button type="button" className="s-btn s-btn-ghost s-btn-sm" onClick={() => call('problem_clear', { sig: x.sig })}>Mark fixed</button>
                      </div>
                      {x.stack && <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-link">Technical details</summary><pre className="mt-2 overflow-x-auto rounded-lg bg-mist p-3 text-xs text-ink">{x.stack}</pre></details>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Save rows as a spreadsheet file (CSV opens in Excel, Google Sheets and Numbers). */
function downloadCsv(name, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@]/.test(t)) t = `'${t}`; // stop spreadsheet apps treating text as a formula
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = `\uFEFF${[cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n')}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
