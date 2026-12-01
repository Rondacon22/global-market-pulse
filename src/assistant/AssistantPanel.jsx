import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X, Send, RotateCcw, Loader2, Check, AlertTriangle, Square } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { DATA_CONFIG } from '../services/config';
import { makeToolHandlers } from './tools';
import { buildContext, runActions, stripTags } from './context';
import { load, save } from '../utils/storage';

const MAX_API_MESSAGES = 50; // offer a fresh chat after this many messages

const SUGGESTIONS = [
  'What’s the global market picture right now?',
  'Where can I see weather risks?',
  'Fastest way to ship from Karachi to Dubai?',
  'How do phone alerts work?',
  'Which sectors are growing in South Asia?',
  'What do the alert colours mean?',
];

/* ---------- tiny, safe markdown (escape first, then a few inline rules) ---------- */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
function Markdown({ text }) {
  const html = useMemo(() => {
    const out = [];
    let list = null;
    const flush = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; } };
    text.split('\n').forEach((line) => {
      const b = line.match(/^\s*[-*•]\s+(.*)$/);
      const n = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (b || n) {
        const tag = b ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
        list.items.push(inline((b || n)[1]));
      } else {
        flush();
        if (line.trim()) out.push(`<p>${inline(line.replace(/^#+\s*/, ''))}</p>`);
      }
    });
    flush();
    return out.join('');
  }, [text]);
  // eslint-disable-next-line react/no-danger
  return <div className="chat-md" dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------- SSE reader ---------- */
async function readEvents(res, onEvent) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('');
      if (data) { try { onEvent(JSON.parse(data)); } catch { /* ignore malformed */ } }
    }
  }
}

let seq = 0;
const uid = () => `m${Date.now().toString(36)}${(seq += 1)}`;

export function AssistantLauncher() {
  const { assistantOpen, setAssistantOpen } = useMarket();
  if (assistantOpen) return null;
  return (
    <button
      type="button"
      onClick={() => setAssistantOpen(true)}
      className="fixed bottom-4 left-4 z-[1300] hidden items-center sm:flex gap-2 rounded-full border border-accent/50 bg-panel px-4 py-2.5 text-sm font-semibold text-fg shadow-2xl ring-4 ring-accent/10 transition-transform hover:scale-[1.03] lg:left-[17rem]"
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Ask the AI assistant"
    >
      <Sparkles size={16} className="text-accent" /> Ask AI
    </button>
  );
}

export default function AssistantPanel() {
  const market = useMarket();
  const { assistantOpen, setAssistantOpen } = market;
  const server = DATA_CONFIG.alertServer;
  const ctxRef = useRef(market);
  ctxRef.current = market;
  const handlers = useMemo(() => makeToolHandlers(() => ctxRef.current), []);

  const saved = useMemo(() => load('chat2', null), []);
  const [display, setDisplay] = useState(() => saved?.display || []);
  const apiRef = useRef(saved?.api || []);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { save('chat2', { display: display.slice(-60), api: apiRef.current }); }, [display]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [display]);
  useEffect(() => { if (assistantOpen) setTimeout(() => inputRef.current?.focus(), 150); }, [assistantOpen]);

  const tooLong = apiRef.current.length >= MAX_API_MESSAGES;

  const patchLast = useCallback((fn) => setDisplay((d) => {
    const copy = d.slice();
    copy[copy.length - 1] = fn(copy[copy.length - 1]);
    return copy;
  }), []);

  const newChat = () => {
    abortRef.current?.abort();
    apiRef.current = [];
    setDisplay([]);
    setBusy(false);
  };

  const send = async (text) => {
    const q = text.trim();
    if (!q || busy || !server || tooLong) return;
    window.dispatchEvent(new Event('gmp:assistant-asked')); // ticks the "Ask the AI helper" checklist item
    setInput('');
    setBusy(true);
    const prior = [...apiRef.current].reverse().find((m) => m.role === 'user')?.content;
    const api = [...apiRef.current, { role: 'user', content: q.slice(0, 1000) }];
    setDisplay((d) => [...d, { id: uid(), role: 'user', text: q }, { id: uid(), role: 'assistant', parts: [], pending: true }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const note = (kind, t) => patchLast((m) => ({ ...m, parts: [...m.parts, { type: kind, text: t, done: true }] }));
    let reply = '';

    try {
      note('tool', 'Reading the live dashboard');
      const context = buildContext(q, prior, handlers);
      const res = await fetch(`${server}/api/chat`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: api, context }), signal: ctrl.signal,
      });
      if (!res.ok) {
        let err = {};
        try { err = await res.json(); } catch { /* ignore */ }
        if (res.status === 429) note('error', 'You’re asking quickly. Please wait a little and try again.');
        else if (res.status === 503 && err.error === 'not_configured') note('error', 'The assistant isn’t switched on for this server yet.');
        else note('error', 'The assistant couldn’t answer. Please try again.');
        api.pop();
      } else {
        let failed = null;
        await readEvents(res, (ev) => {
          if (ev.t === 'text') {
            reply += ev.d;
            const shown = stripTags(reply);
            patchLast((m) => {
              const parts = m.parts.filter((p) => p.type !== 'text');
              return { ...m, parts: [...parts, { type: 'text', text: shown }] };
            });
          } else if (ev.t === 'error') failed = ev.error;
        });
        if (failed) {
          note('error', failed === 'daily_limit'
            ? 'The free assistant has used today’s allowance. It starts again at midnight UTC.'
            : 'The assistant is unavailable right now. Please try again in a moment.');
        }
        if (reply.trim()) {
          runActions(reply, handlers).forEach((label) => note('tool', label));
          api.push({ role: 'assistant', content: stripTags(reply).slice(0, 3000) });
        } else {
          api.pop();
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') note('error', 'Couldn’t reach the assistant. Check your connection and try again.');
      if (reply.trim()) api.push({ role: 'assistant', content: stripTags(reply).slice(0, 3000) }); else api.pop();
    } finally {
      apiRef.current = api;
      patchLast((m) => ({ ...m, pending: false }));
      setBusy(false);
      abortRef.current = null;
    }
  };

  if (!assistantOpen) return null;

  return (
    <div className="fixed inset-0 z-[1350] sm:inset-auto sm:bottom-0 sm:right-0 sm:top-14 sm:w-[420px]" role="dialog" aria-label="AI assistant">
      <aside className="flex h-full flex-col border-l border-line bg-panel shadow-2xl animate-slideIn" style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 ring-1 ring-accent/30"><Sparkles size={16} className="text-accent" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-fg">Market Pulse assistant</h2>
            <p className="truncate text-[11px] text-muted">Ask how things work, where to find them, or what the data says</p>
          </div>
          <button type="button" className="icon-btn" onClick={newChat} title="New chat" aria-label="New chat"><RotateCcw size={14} /></button>
          <button type="button" className="icon-btn" onClick={() => setAssistantOpen(false)} aria-label="Close assistant"><X size={15} /></button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 scroll-thin" aria-live="polite">
          {display.length === 0 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-line bg-raised/60 p-3 text-sm text-fg">
                Hi! I can explain any part of the dashboard, take you to the right place, read the latest numbers, plan a shipment route, or help you think through what the signals mean.
              </div>
              <div className="label">Try asking</div>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => <button key={s} type="button" className="chip py-1.5 text-left" onClick={() => send(s)} disabled={!server}>{s}</button>)}
              </div>
              {!server && <p className="text-xs text-warn">The assistant needs the alert server, which isn’t configured for this build.</p>}
            </div>
          )}
          {display.map((m) => (m.role === 'user' ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-sm text-page">{m.text}</div>
            </div>
          ) : (
            <div key={m.id} className="max-w-[95%] space-y-1.5 text-sm text-fg">
              {m.parts.map((p, i) => {
                if (p.type === 'text') return <Markdown key={i} text={p.text} />;
                if (p.type === 'tool') return (
                  <div key={i} className="inline-flex items-center gap-1.5 rounded-md bg-raised px-2 py-1 text-[11px] text-muted ring-1 ring-line">
                    {p.done ? <Check size={11} className="text-up" /> : <Loader2 size={11} className="animate-spin text-accent" />}{p.text}
                  </div>
                );
                return <div key={i} className="flex items-start gap-1.5 rounded-md bg-warn/10 px-2 py-1.5 text-xs text-warn"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{p.text}</div>;
              })}
              {m.pending && m.parts.length === 0 && <div className="flex items-center gap-1.5 text-xs text-muted"><Loader2 size={12} className="animate-spin" /> Thinking…</div>}
            </div>
          )))}
          {tooLong && <div className="rounded-lg border border-line bg-raised p-3 text-xs text-muted">This chat is getting long. <button type="button" className="font-semibold text-accent" onClick={newChat}>Start a new chat</button> to keep going.</div>}
        </div>

        <form
          className="border-t border-line p-3"
          onSubmit={(e) => { e.preventDefault(); send(input); }}
        >
          <div className="flex items-end gap-2">
            <label htmlFor="assistant-input" className="sr-only">Message the assistant</label>
            <textarea
              id="assistant-input"
              ref={inputRef}
              rows={1}
              className="input max-h-32 min-h-[40px] flex-1 resize-none"
              placeholder={tooLong ? 'Start a new chat to continue' : 'Ask anything about the dashboard…'}
              value={input}
              maxLength={1000}
              disabled={!server || tooLong}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
            />
            {busy ? (
              <button type="button" className="btn h-10 w-10 p-0" onClick={() => abortRef.current?.abort()} aria-label="Stop"><Square size={14} /></button>
            ) : (
              <button type="submit" className="btn btn-primary h-10 w-10 p-0" disabled={!input.trim() || !server || tooLong} aria-label="Send"><Send size={15} /></button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-faint">AI can make mistakes. Data in this app is simulated and nothing here is financial advice.</p>
        </form>
      </aside>
    </div>
  );
}
