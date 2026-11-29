/**
 * AI assistant endpoint: POST /api/chat
 *
 * The browser keeps the conversation and runs the tools (they read and drive the live
 * dashboard). This Worker holds the API key, fixes the system prompt and tool list,
 * enforces size and rate limits, and streams Claude's reply back as Server-Sent Events:
 *   data: {"t":"text","d":"..."}                      text as it is written
 *   data: {"t":"done","content":[...],"stop_reason":...}   the full assistant turn
 *   data: {"t":"error","error":"..."}
 */
import Anthropic from '@anthropic-ai/sdk';
import { TOOL_DEFS } from '../../src/assistant/toolDefs.js';
import { SYSTEM_PROMPT } from './assistantPrompt.js';

const MODEL = 'claude-opus-5-5';
const MAX_MESSAGES = 40; // the app offers "New chat" before this
const MAX_BODY_BYTES = 120_000;
const MAX_USER_CHARS = 2000;

// Streaming + client tools: stream tool inputs as generated; the browser validates them.
const TOOLS = TOOL_DEFS.map((t) => ({ ...t, eager_input_streaming: true }));

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

function validateMessages(messages) {
  if (!Array.isArray(messages) || !messages.length) return 'messages must be a non-empty array';
  if (messages.length > MAX_MESSAGES) return 'conversation_too_long';
  if (messages[0].role !== 'user') return 'first message must be from the user';
  if (messages[messages.length - 1].role !== 'user') return 'last message must be from the user';
  for (const m of messages) {
    if (m.role !== 'user' && m.role !== 'assistant') return 'only user and assistant messages are allowed';
    if (typeof m.content === 'string') {
      if (m.role === 'user' && m.content.length > MAX_USER_CHARS) return 'message too long';
    } else if (!Array.isArray(m.content)) return 'invalid message content';
  }
  return null;
}

/** Handle POST /api/chat. `checkQuota` returns { ok, retryAfter?, reason? }. */
export async function handleChat(req, env, checkQuota) {
  const json = (data, status) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503);
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: 'conversation_too_long' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'invalid json' }, 400); }
  const problem = validateMessages(body?.messages);
  if (problem) return json({ error: problem }, problem === 'conversation_too_long' ? 413 : 400);

  const quota = await checkQuota();
  if (!quota.ok) {
    return new Response(JSON.stringify({ error: 'rate_limited', reason: quota.reason }), {
      status: 429, headers: { 'content-type': 'application/json', 'retry-after': String(quota.retryAfter || 60) },
    });
  }

  // ANTHROPIC_BASE_URL is only for local testing against a mock; production uses the default.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const write = (obj) => writer.write(enc.encode(sse(obj))).catch(() => {});

  const run = async () => {
    try {
      const stream = client.beta.messages.stream({
        model: MODEL,
        // Cost cap for a public endpoint; answers are asked to be short.
        max_tokens: 4096,
        // Help-desk chat: low effort keeps replies quick; thinking stays adaptive.
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default', // if a reply is declined by a safety classifier, retry on the recommended fallback model
        cache_control: { type: 'ephemeral' }, // system prompt + tools are identical on every request
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages: body.messages,
      });
      stream.on('text', (delta) => { write({ t: 'text', d: delta }); });
      const message = await stream.finalMessage();
      await write({ t: 'done', content: message.content, stop_reason: message.stop_reason, stop_details: message.stop_details ?? null });
    } catch (e) {
      let error = 'The assistant is unavailable right now. Please try again in a moment.';
      if (e instanceof Anthropic.RateLimitError) error = 'The assistant is busy right now. Please try again in a minute.';
      else if (e instanceof Anthropic.AuthenticationError) error = 'The assistant is not set up correctly (API key rejected).';
      else if (e instanceof Anthropic.BadRequestError) error = 'That conversation could not be processed. Start a new chat and try again.';
      else if (e instanceof Anthropic.APIError) console.warn('chat api error', e.status, e.message);
      else console.warn('chat error', e?.message || e);
      await write({ t: 'error', error });
    } finally {
      writer.close().catch(() => {});
    }
  };
  // Keep the Worker alive until the stream finishes.
  const done = run();
  return { response: new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } }), done };
}
