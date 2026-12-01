/**
 * WhatsApp Business Cloud API (Meta's official API) — server side only.
 *
 *   GET  /api/whatsapp/webhook   Meta's one-time webhook verification (hub.challenge)
 *   POST /api/whatsapp/webhook   incoming messages + delivery/read statuses
 *                                (X-Hub-Signature-256 checked against the App Secret)
 *   POST /api/wa-click           anonymous click count from the website's buttons
 *
 * The bot only ever REPLIES to people who wrote first (inside WhatsApp's 24-hour
 * customer-service window), so no message templates, opt-in list or paid
 * business-initiated messages are involved.
 *
 * Secrets (Cloudflare Worker secrets, never in the website or app):
 *   WHATSAPP_TOKEN            permanent System User access token
 *   WHATSAPP_PHONE_NUMBER_ID  the business phone number's ID (not the number)
 *   WHATSAPP_VERIFY_TOKEN     any long random string you also paste into Meta
 *   WHATSAPP_APP_SECRET       Meta app secret, used to verify webhook signatures
 * Optional variable: WHATSAPP_API_VERSION (default below).
 */
import { isOpen } from '../../src/whatsapp/hours.js';
import { COUNTRY_BY_ISO3 } from '../../src/data/countries.js';
import { pctChange, sentimentScore, isoListFor } from '../../src/engine/metrics.js';
import { SITE_URL } from '../../src/site/meta.js';
import { WHATSAPP } from '../../src/whatsapp/config.js';

const API_VERSION = 'v23.0';
const HOURS = WHATSAPP.hours; // same business hours as the website (src/whatsapp/config.js)
const REPLY_WITHIN_HOURS = WHATSAPP.replyWithinHours;
const HANDOFF_MS = 24 * 3_600_000; // the bot stays quiet this long after "talk to a person"
const WINDOW_MS = 24 * 3_600_000; // WhatsApp's customer-service window
const KEEP_MS = 90 * 24 * 3_600_000; // conversation retention
const CLICKS_PER_IP_PER_HOUR = 60;

export const whatsappConfigured = (env) => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN);

// WHATSAPP_API_BASE is only for local tests against a mock; production uses Meta's Graph API.
const graphUrl = (env) => `${env.WHATSAPP_API_BASE || 'https://graph.facebook.com'}/${env.WHATSAPP_API_VERSION || API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;


/* ------------------------------ Worker side ------------------------------ */

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function validSignature(raw, header, secret) {
  if (!header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = `sha256=${hex(await crypto.subtle.sign('HMAC', key, raw))}`;
  if (expected.length !== header.length) return false;
  let d = 0;
  for (let i = 0; i < expected.length; i += 1) d |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return d === 0;
}

/**
 * Handles the webhook in the Worker (it needs the raw body for the signature),
 * then hands verified payloads to the Durable Object. Returns null for other paths.
 */
export async function handleWebhook(req, env, ctx, stub) {
  const url = new URL(req.url);
  if (url.pathname !== '/api/whatsapp/webhook') return null;
  if (!whatsappConfigured(env)) return new Response('WhatsApp is not configured', { status: 503 });

  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === env.WHATSAPP_VERIFY_TOKEN;
    return ok ? new Response(url.searchParams.get('hub.challenge') || '', { status: 200 }) : new Response('Forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const raw = await req.arrayBuffer();
  if (raw.byteLength > 256 * 1024 || !(await validSignature(raw, req.headers.get('X-Hub-Signature-256'), env.WHATSAPP_APP_SECRET))) {
    return new Response('Invalid signature', { status: 401 });
  }
  // Answer Meta at once (it retries slow webhooks); process in the background.
  ctx.waitUntil(stub.fetch('https://internal/internal/wa', { method: 'POST', body: raw }).catch((e) => console.warn('wa process', e.message)));
  return new Response('ok', { status: 200 });
}

/* --------------------------- Durable Object side -------------------------- */

export function initWhatsAppTables(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS wa_clicks (day TEXT NOT NULL, source TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, source))`);
  sql.exec(`CREATE TABLE IF NOT EXISTS wa_users (wa_id TEXT PRIMARY KEY, name TEXT, state TEXT NOT NULL, handoff_until INTEGER NOT NULL, last_in INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS wa_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, wa_id TEXT NOT NULL, dir TEXT NOT NULL, body TEXT NOT NULL, msg_id TEXT, status TEXT, error TEXT)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS wa_seen (msg_id TEXT PRIMARY KEY, created INTEGER NOT NULL)`);
}

/** Send one message through the Cloud API, with retries on rate limits and server errors. */
async function send(env, sql, waId, message, logText) {
  const url = graphUrl(env);
  const body = JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: waId, ...message });
  let lastError = '';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await new Promise((r) => setTimeout(r, attempt * 2000));
    try {
      const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' }, body });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        sql.exec('INSERT INTO wa_log (created, wa_id, dir, body, msg_id, status) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), waId, 'out', logText, data.messages?.[0]?.id || null, 'sent');
        return { ok: true };
      }
      lastError = `${res.status} ${data.error?.code || ''} ${data.error?.message || ''}`.trim();
      // Retry only what can succeed later: rate limits (429, code 130429/131056) and Meta-side errors.
      const retry = res.status === 429 || res.status >= 500 || [130429, 131056, 131000].includes(data.error?.code);
      if (!retry) break;
    } catch (e) {
      lastError = e.message;
    }
  }
  sql.exec('INSERT INTO wa_log (created, wa_id, dir, body, status, error) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), waId, 'out', logText, 'failed', lastError.slice(0, 300));
  console.warn('whatsapp send failed', lastError);
  return { ok: false, error: lastError };
}

const text = (body) => ({ type: 'text', text: { body, preview_url: true } });

const MENU_TEXT = 'Hi! This is Global Market Pulse. How can we help?\n\n1) Today’s market brief\n2) Talk to a person\n3) Business hours\n\nTap a button or reply 1, 2 or 3.';
const menu = () => ({
  type: 'interactive',
  interactive: {
    type: 'button',
    body: { text: MENU_TEXT },
    action: {
      buttons: [
        { type: 'reply', reply: { id: 'brief', title: 'Market brief' } },
        { type: 'reply', reply: { id: 'agent', title: 'Talk to a person' } },
        { type: 'reply', reply: { id: 'hours', title: 'Business hours' } },
      ],
    },
  },
});

function brief(sim) {
  const i = sim.length - 1;
  const all = isoListFor('all');
  const moves = all.map((iso) => [COUNTRY_BY_ISO3[iso].name, pctChange(sim.countries[iso].hist.stock, i, 1)]).sort((a, b) => b[1] - a[1]);
  const f = ([n, v]) => `${n} ${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
  return [
    `📊 Market brief (simulated data, updated every minute)`,
    `Global sentiment: ${Math.round(sentimentScore(sim, i, all))}/100`,
    `▲ Top: ${moves.slice(0, 3).map(f).join(', ')}`,
    `▼ Bottom: ${moves.slice(-3).reverse().map(f).join(', ')}`,
    '',
    `Full brief: ${SITE_URL}/insights/`,
    `Live dashboard: ${SITE_URL}/app/`,
    '',
    'Reply menu for more options.',
  ].join('\n');
}

function hoursText(now) {
  return `🕘 We’re available ${HOURS.label}.\n${isOpen(HOURS, new Date(now)) ? 'We’re open now.' : `We’re closed right now and usually reply within ${REPLY_WITHIN_HOURS} hours.`}\n\nReply 2 to talk to a person, or menu for options.`;
}

function choiceOf(msg) {
  const raw = msg.type === 'interactive' ? (msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || '')
    : msg.type === 'button' ? (msg.button?.payload || msg.button?.text || '')
      : msg.type === 'text' ? msg.text?.body || '' : '';
  const t = raw.trim().toLowerCase();
  if (/^(1|brief)$|market|brief|movers/.test(t)) return 'brief';
  if (/^(2|agent)$|person|human|agent|someone|support|talk/.test(t)) return 'agent';
  if (/^(3|hours)$|hours|open|timing/.test(t)) return 'hours';
  if (/^(menu|start|hi|hello|hey|salam|assalam)/.test(t)) return 'menu';
  return 'other';
}

const preview = (msg) => (msg.type === 'text' ? msg.text?.body : msg.type === 'interactive' ? `[button] ${msg.interactive?.button_reply?.title || ''}` : `[${msg.type}]`) || '';

/** Process a verified webhook payload (called by the Durable Object). */
export async function processWebhook(env, sql, sim, payload) {
  const now = Date.now();
  sql.exec('DELETE FROM wa_log WHERE created < ?', now - KEEP_MS);
  sql.exec('DELETE FROM wa_users WHERE last_in < ?', now - KEEP_MS);
  sql.exec('DELETE FROM wa_seen WHERE created < ?', now - 7 * 24 * 3_600_000);

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      if (v.metadata?.phone_number_id && v.metadata.phone_number_id !== env.WHATSAPP_PHONE_NUMBER_ID) continue;

      // Delivery and read receipts for messages we sent.
      for (const st of v.statuses || []) {
        sql.exec('UPDATE wa_log SET status = ?, error = ? WHERE msg_id = ?', st.status, st.errors?.[0] ? `${st.errors[0].code} ${st.errors[0].title}` : null, st.id);
      }

      for (const msg of v.messages || []) {
        // Meta can deliver the same webhook more than once.
        if (sql.exec('SELECT 1 FROM wa_seen WHERE msg_id = ?', msg.id).toArray().length) continue;
        sql.exec('INSERT INTO wa_seen (msg_id, created) VALUES (?, ?)', msg.id, now);

        const waId = String(msg.from || '').replace(/\D/g, '');
        if (!waId) continue;
        const name = v.contacts?.find((c) => c.wa_id === waId)?.profile?.name || null;
        const user = sql.exec('SELECT state, handoff_until FROM wa_users WHERE wa_id = ?', waId).toArray()[0] || { state: 'bot', handoff_until: 0 };
        sql.exec(`INSERT INTO wa_users (wa_id, name, state, handoff_until, last_in) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(wa_id) DO UPDATE SET name = COALESCE(excluded.name, name), last_in = excluded.last_in`, waId, name, user.state, user.handoff_until, now);
        sql.exec('INSERT INTO wa_log (created, wa_id, dir, body, msg_id, status) VALUES (?, ?, ?, ?, ?, ?)', now, waId, 'in', String(preview(msg)).slice(0, 4000), msg.id, 'received');

        // Blue ticks: tell the sender we've read it.
        fetch(graphUrl(env), {
          method: 'POST', headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: msg.id }),
        }).catch(() => {});

        const choice = choiceOf(msg);
        const withPerson = user.state === 'agent' && user.handoff_until > now;
        if (withPerson && choice !== 'menu') continue; // a person is handling this chat; the bot stays quiet

        if (choice === 'brief') await send(env, sql, waId, text(brief(sim)), '[bot] market brief');
        else if (choice === 'hours') await send(env, sql, waId, text(hoursText(now)), '[bot] business hours');
        else if (choice === 'agent') {
          sql.exec('UPDATE wa_users SET state = ?, handoff_until = ? WHERE wa_id = ?', 'agent', now + HANDOFF_MS, waId);
          const open = isOpen(HOURS, new Date(now));
          await send(env, sql, waId, text(`👋 Thanks${name ? `, ${name}` : ''}! A person from our team will reply here${open ? ' shortly' : `. We’re closed right now and usually reply within ${REPLY_WITHIN_HOURS} hours`}.\n\nWrite your question below. Reply menu any time to go back to the assistant.`), '[bot] handed over to a person');
        } else {
          if (user.state === 'agent') sql.exec('UPDATE wa_users SET state = ?, handoff_until = 0 WHERE wa_id = ?', 'bot', waId);
          await send(env, sql, waId, menu(), '[bot] menu');
        }
      }
    }
  }
}

/** POST /api/wa-click — counts which button was clicked, per day. Nothing personal is stored. */
export async function countClick(sql, req, overLimit) {
  let source = 'unknown';
  try { source = String(JSON.parse(await req.text()).source || 'unknown'); } catch { /* keep default */ }
  source = source.replace(/[^\w:/.-]/g, '').slice(0, 40) || 'unknown';
  if (overLimit('waclick', CLICKS_PER_IP_PER_HOUR)) return new Response(null, { status: 204 });
  const day = new Date().toISOString().slice(0, 10);
  sql.exec('INSERT INTO wa_clicks (day, source, n) VALUES (?, ?, 1) ON CONFLICT(day, source) DO UPDATE SET n = n + 1', day, source);
  sql.exec('DELETE FROM wa_clicks WHERE day < ?', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10));
  return new Response(null, { status: 204 });
}

/** Data for the owner's /inbox page, and the reply / release actions. */
export async function inboxWhatsApp(env, sql, body) {
  const now = Date.now();
  let notice = null;
  if (body.action === 'wa_reply' && typeof body.wa_id === 'string' && typeof body.text === 'string' && body.text.trim()) {
    const user = sql.exec('SELECT last_in FROM wa_users WHERE wa_id = ?', body.wa_id).toArray()[0];
    if (!whatsappConfigured(env)) notice = 'WhatsApp is not configured on the server yet.';
    else if (!user || now - user.last_in > WINDOW_MS) notice = 'More than 24 hours have passed since their last message, so WhatsApp only allows paid template messages. Ask them to message you again.';
    else {
      // Keep the person in charge of this chat for another day.
      sql.exec('UPDATE wa_users SET state = ?, handoff_until = ? WHERE wa_id = ?', 'agent', now + HANDOFF_MS, body.wa_id);
      const r = await send(env, sql, body.wa_id, text(body.text.trim().slice(0, 4000)), body.text.trim().slice(0, 4000));
      if (!r.ok) notice = `WhatsApp did not accept the message: ${r.error}`;
    }
  }
  if (body.action === 'wa_release' && typeof body.wa_id === 'string') {
    sql.exec('UPDATE wa_users SET state = ?, handoff_until = 0 WHERE wa_id = ?', 'bot', body.wa_id);
  }
  const since = new Date(now - 30 * 86_400_000).toISOString().slice(0, 10);
  return {
    enabled: whatsappConfigured(env),
    notice,
    clicks: sql.exec('SELECT source, SUM(n) AS n FROM wa_clicks WHERE day >= ? GROUP BY source ORDER BY n DESC', since).toArray(),
    clicksByDay: sql.exec('SELECT day, SUM(n) AS n FROM wa_clicks WHERE day >= ? GROUP BY day ORDER BY day', since).toArray(),
    threads: sql.exec('SELECT wa_id, name, state, handoff_until, last_in FROM wa_users ORDER BY last_in DESC LIMIT 100').toArray()
      .map((u) => ({ ...u, withPerson: u.state === 'agent' && u.handoff_until > now, canReply: now - u.last_in <= WINDOW_MS })),
    log: sql.exec('SELECT id, created, wa_id, dir, body, status, error FROM wa_log ORDER BY id DESC LIMIT 500').toArray(),
  };
}
