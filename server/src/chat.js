/**
 * Free AI assistant endpoint: POST /api/chat  (Cloudflare Workers AI, free daily allocation)
 *
 * The browser sends the recent conversation plus a compact JSON snapshot of the live
 * dashboard data relevant to the question. The model answers from that data in a single
 * request and may end its reply with action tags (e.g. [[open:routes]]) that the app
 * carries out. Replies stream back as Server-Sent Events:
 *   data: {"t":"text","d":"..."}   text as it is written
 *   data: {"t":"done"}
 *   data: {"t":"error","error":"daily_limit" | "unavailable"}
 */
import { SYSTEM_PROMPT } from './assistantPrompt.js';

export const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const MAX_HISTORY = 8; // earlier turns kept for follow-up questions
const MAX_USER_CHARS = 1000;
const MAX_CONTEXT_CHARS = 7000;

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

function validate(body) {
  const msgs = body?.messages;
  if (!Array.isArray(msgs) || !msgs.length || msgs.length > 60) return 'invalid messages';
  for (const m of msgs) {
    if ((m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return 'invalid message';
    if (m.content.length > 4000) return 'message too long';
  }
  const last = msgs[msgs.length - 1];
  if (last.role !== 'user') return 'last message must be from the user';
  if (last.content.length > MAX_USER_CHARS) return 'message too long';
  if (body.context != null && (typeof body.context !== 'string' || body.context.length > MAX_CONTEXT_CHARS)) return 'invalid context';
  return null;
}

/** Pull text out of one Workers AI stream event (handles both event shapes it uses). */
export function eventText(json) {
  if (typeof json.response === 'string') return json.response;
  const delta = json.choices?.[0]?.delta?.content;
  return typeof delta === 'string' ? delta : '';
}

/** Re-emit a Workers AI SSE stream as our own simple events. */
export async function pipeModelStream(stream, write) {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const text = eventText(JSON.parse(data));
        if (text) await write({ t: 'text', d: text });
      } catch { /* ignore keep-alives and partial lines */ }
    }
  }
}

/** Handle POST /api/chat. `checkQuota` returns { ok, retryAfter? }. */
export async function handleChat(req, env, checkQuota) {
  const json = (data, status, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });
  if (!env.AI) return json({ error: 'not_configured' }, 503);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }
  const problem = validate(body);
  if (problem) return json({ error: problem }, 400);

  const quota = await checkQuota();
  if (!quota.ok) return json({ error: 'rate_limited' }, 429, { 'retry-after': String(quota.retryAfter || 60) });

  const history = body.messages.slice(-MAX_HISTORY);
  const question = history.pop().content;
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
    { role: 'user', content: `LIVE DASHBOARD DATA (JSON, current as of this message):\n${body.context || '{}'}\n\nUSER QUESTION:\n${question}` },
  ];

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const write = (obj) => writer.write(enc.encode(sse(obj))).catch(() => {});

  const run = async () => {
    try {
      const stream = await env.AI.run(MODEL, { messages, stream: true, max_tokens: 700, temperature: 0.3 });
      await pipeModelStream(stream, write);
      await write({ t: 'done' });
    } catch (e) {
      const msg = String(e?.message || e);
      // Error 4006 = the account's free daily allocation is used up.
      const daily = /4006|neuron|allocation|daily/i.test(msg);
      if (!daily) console.warn('workers ai error', msg);
      await write({ t: 'error', error: daily ? 'daily_limit' : 'unavailable' });
    } finally {
      writer.close().catch(() => {});
    }
  };
  const done = run();
  return { response: new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } }), done };
}
