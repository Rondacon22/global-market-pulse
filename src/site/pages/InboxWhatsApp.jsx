import { useMemo, useState } from 'react';
import { Send, Bot, UserRound, AlertTriangle } from 'lucide-react';
import { WhatsAppIcon } from '../../whatsapp/WhatsApp';

const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** WhatsApp section of the owner's inbox: click counts and conversations with a reply box. */
export default function InboxWhatsApp({ wa, busy, call }) {
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState('');
  const byUser = useMemo(() => {
    const m = {};
    (wa?.log || []).forEach((l) => { (m[l.wa_id] ||= []).unshift(l); });
    return m;
  }, [wa]);
  if (!wa) return <p className="s-body mt-6">WhatsApp data is not available from the server yet.</p>;
  const total = wa.clicks.reduce((a, c) => a + c.n, 0);
  const max = Math.max(1, ...wa.clicksByDay.map((d) => d.n));
  const thread = wa.threads.find((t) => t.wa_id === open);

  return (
    <div className="mt-6 space-y-8">
      {!wa.enabled && (
        <p className="flex items-start gap-2 rounded-xl bg-[#FFFBEB] p-4 text-sm text-[#78350F] ring-1 ring-[#FDE68A]">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          The auto-reply bot is not connected yet. Click counts work already; conversations appear here once the WhatsApp Cloud API secrets are added (see the setup guide in the README).
        </p>
      )}
      {wa.notice && <p role="alert" className="rounded-xl bg-[#FEF2F2] p-4 text-sm text-[#7F1D1D]">{wa.notice}</p>}

      <section aria-labelledby="wa-clicks" className="rounded-2xl p-6 ring-1 ring-stone">
        <h2 id="wa-clicks" className="text-lg font-semibold text-ink">Button clicks, last 30 days: <span className="num">{total}</span></h2>
        {total === 0 ? <p className="s-body mt-2">No clicks yet.</p> : (
          <div className="mt-6 grid grid-cols-12 gap-6">
            <div className="col-span-12 lg:col-span-7">
              <div className="flex h-32 items-end gap-1" role="img" aria-label={`Clicks per day, ${wa.clicksByDay.map((d) => `${d.day}: ${d.n}`).join(', ')}`}>
                {wa.clicksByDay.map((d) => <div key={d.day} className="flex-1 rounded-t bg-[#25D366]" style={{ height: `${(d.n / max) * 100}%`, minHeight: 2 }} title={`${d.day}: ${d.n}`} />)}
              </div>
            </div>
            <ul className="col-span-12 space-y-2 text-sm lg:col-span-5">
              {wa.clicks.slice(0, 8).map((c) => <li key={c.source} className="flex justify-between gap-4"><span className="truncate text-slate">{c.source}</span><span className="num font-semibold text-ink">{c.n}</span></li>)}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="wa-threads" className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="wa-threads" className="text-lg font-semibold text-ink">Conversations</h2>
          {wa.threads.length === 0 && <p className="s-body mt-2">No WhatsApp conversations yet.</p>}
          <ul className="mt-4 space-y-2">
            {wa.threads.map((t) => (
              <li key={t.wa_id}>
                <button type="button" onClick={() => { setOpen(t.wa_id); setDraft(''); }} aria-current={open === t.wa_id ? 'true' : undefined} className={`w-full rounded-xl p-4 text-left ring-1 ${open === t.wa_id ? 'bg-mist ring-navy' : 'ring-stone hover:bg-mist'}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-ink">{t.name || `+${t.wa_id}`}</span>
                    {t.withPerson && <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#92400E]">Waiting for you</span>}
                  </span>
                  <span className="mt-1 block text-sm text-slate">+{t.wa_id} · {fmt(t.last_in)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="col-span-12 lg:col-span-8">
          {!thread ? <p className="s-body rounded-2xl p-6 ring-1 ring-stone">Choose a conversation to read and reply.</p> : (
            <div className="rounded-2xl ring-1 ring-stone">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone p-4">
                <div><div className="font-semibold text-ink">{thread.name || `+${thread.wa_id}`}</div><div className="text-sm text-slate">{thread.withPerson ? 'You are handling this chat (the bot is quiet).' : 'The bot is answering this chat.'}</div></div>
                {thread.withPerson && <button type="button" className="s-btn s-btn-ghost s-btn-sm" disabled={busy} onClick={() => call('wa_release', { wa_id: thread.wa_id })}><Bot size={16} aria-hidden="true" /> Hand back to the bot</button>}
              </div>
              <ol className="max-h-[480px] space-y-3 overflow-y-auto p-4" tabIndex={0} aria-label="Messages">
                {(byUser[thread.wa_id] || []).map((l) => (
                  <li key={l.id} className={`flex ${l.dir === 'out' ? 'justify-end' : ''}`}>
                    <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${l.dir === 'out' ? 'bg-[#DCF8C6] text-ink' : 'bg-mist text-ink ring-1 ring-stone'}`}>
                      <div className="mb-1 flex items-center gap-1 text-xs text-slate">
                        {l.dir === 'out' ? (l.body.startsWith('[bot]') ? <Bot size={12} aria-hidden="true" /> : <UserRound size={12} aria-hidden="true" />) : <WhatsAppIcon size={12} />}
                        {fmt(l.created)}{l.dir === 'out' && ` · ${l.status}`}
                      </div>
                      <p className="whitespace-pre-wrap text-[15px]">{l.body}</p>
                      {l.error && <p className="mt-1 text-xs text-[#B91C1C]">{l.error}</p>}
                    </div>
                  </li>
                ))}
              </ol>
              <form className="flex flex-col gap-2 border-t border-stone p-4 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { call('wa_reply', { wa_id: thread.wa_id, text: draft }); setDraft(''); } }}>
                <label htmlFor="wa-reply" className="sr-only">Reply on WhatsApp</label>
                <textarea id="wa-reply" rows={2} className="s-input h-auto flex-1 py-3" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={!thread.canReply || busy} placeholder={thread.canReply ? 'Write a reply…' : 'More than 24 hours since their last message: WhatsApp only allows replies within 24 hours.'} />
                <button type="submit" className="s-btn s-btn-primary" disabled={!thread.canReply || busy || !draft.trim()}><Send size={16} aria-hidden="true" /> Send</button>
              </form>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
