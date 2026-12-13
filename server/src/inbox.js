/**
 * Contact form, newsletter sign-ups and the owner's private inbox.
 * Everything lives in the Market Durable Object's SQLite storage (free plan).
 *
 *   POST /api/contact     { name, contactMethod: 'email'|'whatsapp', email?, phone?: { cc, number },
 *                           topic, message, website }  (website = honeypot)
 *                         The preferred method's field is required; the other is optional.
 *   POST /api/newsletter  { email, website }
 *   GET  /api/inbox       → { claimed }
 *   POST /api/errors      { message, stack, page, browser }  crash reports from visitors' browsers
 *   POST /api/inbox       { password, action: 'claim' | 'list' | 'delete' | 'unsubscribe' | 'status'
 *                                  | 'notify_on' | 'notify_off' | 'notify_test' | 'problem_clear' | 'problems_clear',
 *                           id?, status?, sig?, email?, subscription?, endpoint? }
 *
 * Crash reports hold no personal data: the error text, where in the code it
 * happened, the page path (no query string) and the browser family. The same
 * problem is counted, not stored twice. The owner is notified once per new problem.
 *
 * New contact messages are pushed straight to the owner's devices that turned on
 * "Notify me on this device" in the inbox (free Web Push; no email or WhatsApp service).
 *
 * The inbox password is chosen by whoever opens /inbox first (the site owner, right
 * after deploying). It is stored as a salted PBKDF2-SHA-256 hash, never in plain text.
 */

import { normalizePhone } from '../../src/utils/phone.js';
import { backupKey, makeBackup, restoreBackup } from './backup.js';

const MAX_MESSAGES = 500;
const MAX_SUBSCRIBERS = 5000;
const CONTACT_PER_IP_PER_HOUR = 5;
const NEWSLETTER_PER_IP_PER_HOUR = 5;
const LOGIN_PER_IP_PER_HOUR = 10;
const ERRORS_PER_IP_PER_HOUR = 20;
const MAX_PROBLEMS = 100;
const STATUSES = ['new', 'replied', 'done'];
const PBKDF2_ITERATIONS = 100_000; // the Workers runtime maximum

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;
const TOPICS = ['General question', 'Using the dashboard', 'Data & methodology', 'Partnership', 'Bug report', 'Other'];

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

const clean = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '');

async function sha1(text) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return b64(bits);
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function initInboxTables(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL, body TEXT NOT NULL)`);
  // Contact preference (added later; older rows default to email).
  const cols = sql.exec('PRAGMA table_info(messages)').toArray().map((c) => c.name);
  if (!cols.includes('contact_method')) sql.exec(`ALTER TABLE messages ADD COLUMN contact_method TEXT NOT NULL DEFAULT 'email'`);
  if (!cols.includes('phone')) sql.exec(`ALTER TABLE messages ADD COLUMN phone TEXT NOT NULL DEFAULT ''`);
  if (!cols.includes('status')) sql.exec(`ALTER TABLE messages ADD COLUMN status TEXT NOT NULL DEFAULT 'new'`);
  sql.exec(`CREATE TABLE IF NOT EXISTS problems (sig TEXT PRIMARY KEY, message TEXT NOT NULL, stack TEXT NOT NULL, page TEXT NOT NULL,
    browser TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, count INTEGER NOT NULL)`);
  // The WhatsApp Business API integration was removed: drop its tables and data.
  ['wa_clicks', 'wa_users', 'wa_log', 'wa_seen'].forEach((t) => sql.exec(`DROP TABLE IF EXISTS ${t}`));
  sql.exec(`CREATE TABLE IF NOT EXISTS newsletter (email TEXT PRIMARY KEY, created INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS owner_push (endpoint TEXT PRIMARY KEY, sub TEXT NOT NULL, created INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS owner (k TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL)`);
}

const MAX_OWNER_DEVICES = 10;
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Returns a Response if `pathname` is one of ours, otherwise null.
 * hooks: { checkEndpoint(url) → error|null, push(subscription, payload) → { ok, gone }, vapidPublicKey() }
 */
export async function handleInbox(sql, req, pathname, hooks = {}) {
  if (!['/api/contact', '/api/newsletter', '/api/inbox', '/api/errors'].includes(pathname)) return null;
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const hour = Math.floor(now / 3_600_000);
  const overLimit = (kind, limit) => {
    sql.exec('DELETE FROM quota WHERE exp < ?', now);
    const n = sql.exec('INSERT INTO quota (k, n, exp) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n', `${kind}:${ip}:${hour}`, (hour + 1) * 3_600_000).one().n;
    return n > limit;
  };

  if (pathname === '/api/inbox' && req.method === 'GET') {
    return json({ claimed: sql.exec('SELECT COUNT(*) AS n FROM owner').one().n > 0 });
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400);

  if (pathname === '/api/contact') {
    // Bots fill every field, including the hidden one. Pretend it worked.
    if (clean(body.website, 200)) return json({ ok: true });
    const name = clean(body.name, 120);
    const method = body.contactMethod === 'whatsapp' ? 'whatsapp' : 'email';
    const email = clean(body.email, 254);
    const rawPhone = body.phone && typeof body.phone === 'object' ? body.phone : {};
    const phoneTyped = clean(String(rawPhone.number ?? ''), 30);
    const phone = phoneTyped ? normalizePhone(clean(String(rawPhone.cc ?? ''), 4), phoneTyped) : '';
    const topic = TOPICS.includes(body.topic) ? body.topic : 'Other';
    const message = clean(body.message, 5000);
    const errors = {};
    if (name.length < 2) errors.name = 'Please enter your name.';
    // The preferred method is required; the other one only has to be valid if filled in.
    if ((method === 'email' || email) && !EMAIL.test(email)) errors.email = 'Please enter a valid email address, like name@example.com.';
    if ((method === 'whatsapp' || phoneTyped) && !phone) errors.phone = 'Please enter a valid WhatsApp number.';
    if (message.length < 10) errors.message = 'Please write a message of at least 10 characters.';
    if (Object.keys(errors).length) return json({ error: 'Please check the highlighted fields.', fields: errors }, 400);
    if (overLimit('contact', CONTACT_PER_IP_PER_HOUR)) return json({ error: 'Too many messages from this network. Please try again in an hour.' }, 429);
    const id = sql.exec('INSERT INTO messages (created, name, email, phone, contact_method, topic, body) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id', now, name, email, phone || '', method, topic, message).one().id;
    // Tell the owner straight away. A failed notification never fails the message.
    const how = method === 'whatsapp' ? `WhatsApp +${phone}` : `email ${email}`;
    await notifyOwner(sql, hooks, {
      title: `✉️ New message from ${short(name, 40)}`,
      body: `${topic} · reply by ${how}\n${short(message.replace(/\s+/g, ' '), 140)}`,
      tag: `gmp-inbox-${id}`,
      url: 'inbox/',
    });
    sql.exec('DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT ?)', MAX_MESSAGES);
    return json({ ok: true });
  }

  if (pathname === '/api/errors') {
    if (overLimit('errors', ERRORS_PER_IP_PER_HOUR)) return json({ ok: true }); // quietly drop floods
    const message = clean(body.message, 300);
    if (!message) return json({ ok: true });
    const stack = clean(body.stack, 1200);
    const page = clean(String(body.page || '').split(/[?#]/)[0], 120) || '/';
    const browser = clean(body.browser, 40) || 'Unknown';
    const sig = await sha1(`${message}|${stack.split('\n')[0] || ''}`);
    const seen = sql.exec('SELECT count FROM problems WHERE sig = ?', sig).toArray()[0];
    if (seen) {
      sql.exec('UPDATE problems SET last = ?, count = count + 1, page = ?, browser = ? WHERE sig = ?', now, page, browser, sig);
    } else {
      sql.exec('INSERT INTO problems (sig, message, stack, page, browser, first, last, count) VALUES (?, ?, ?, ?, ?, ?, ?, 1)', sig, message, stack, page, browser, now, now);
      sql.exec('DELETE FROM problems WHERE sig NOT IN (SELECT sig FROM problems ORDER BY last DESC LIMIT ?)', MAX_PROBLEMS);
      // A new kind of problem: tell the owner once (at most once an hour).
      if (!overLimit('problem-note', 1)) {
        await notifyOwner(sql, hooks, { title: '⚠️ New problem on the site', body: `${short(message, 120)}\nOn ${page} · ${browser}`, tag: 'gmp-problem', url: 'inbox/' });
      }
    }
    return json({ ok: true });
  }

  if (pathname === '/api/newsletter') {
    if (clean(body.website, 200)) return json({ ok: true });
    const email = clean(body.email, 254).toLowerCase();
    if (!EMAIL.test(email)) return json({ error: 'Please enter a valid email address.', fields: { email: 'Please enter a valid email address.' } }, 400);
    if (overLimit('news', NEWSLETTER_PER_IP_PER_HOUR)) return json({ error: 'Too many sign-ups from this network. Please try again later.' }, 429);
    if (sql.exec('SELECT COUNT(*) AS n FROM newsletter').one().n >= MAX_SUBSCRIBERS) return json({ error: 'The list is full right now. Please try again later.' }, 503);
    sql.exec('INSERT INTO newsletter (email, created) VALUES (?, ?) ON CONFLICT(email) DO NOTHING', email, now);
    return json({ ok: true });
  }

  // ---- /api/inbox (owner only) ----
  const password = typeof body.password === 'string' ? body.password : '';
  const row = sql.exec('SELECT salt, hash FROM owner WHERE k = ?', 'inbox').toArray()[0];
  // Restoring a backup into an inbox that has no password yet (e.g. after data loss).
  // Safe: whoever opens an empty inbox first can set its password anyway.
  if (body.action === 'restore' && !row) {
    const r = await restoreBackup(sql, body.backup, body.key, hooks.transact);
    return json(r, r.error ? 400 : 200);
  }
  if (body.action === 'claim') {
    if (row) return json({ error: 'This inbox already has a password.' }, 409);
    if (password.length < 10 || password.length > 200) return json({ error: 'Choose a password of at least 10 characters.' }, 400);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    sql.exec('INSERT INTO owner (k, salt, hash) VALUES (?, ?, ?)', 'inbox', b64(salt), await hashPassword(password, salt));
  } else {
    if (!row) return json({ error: 'No password has been set yet.', unclaimed: true }, 409);
    // Only wrong passwords count towards the limit, so normal use of the inbox never locks the owner out.
    const failKey = `login:${ip}:${hour}`;
    sql.exec('DELETE FROM quota WHERE exp < ?', now);
    const fails = sql.exec('SELECT n FROM quota WHERE k = ?', failKey).toArray()[0]?.n || 0;
    if (fails >= LOGIN_PER_IP_PER_HOUR) return json({ error: 'Too many wrong passwords. Please try again in an hour.' }, 429);
    if (!sameString(await hashPassword(password, unb64(row.salt)), row.hash)) {
      overLimit('login', LOGIN_PER_IP_PER_HOUR);
      return json({ error: 'Wrong password.' }, 401);
    }
  }

  if (body.action === 'notify_on') {
    const sub = body.subscription;
    const err = !sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1024 || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string'
      ? 'This browser did not provide a valid notification address.'
      : hooks.checkEndpoint?.(sub.endpoint);
    if (err) return json({ error: err }, 400);
    const exists = sql.exec('SELECT 1 FROM owner_push WHERE endpoint = ?', sub.endpoint).toArray().length;
    if (!exists && sql.exec('SELECT COUNT(*) AS n FROM owner_push').one().n >= MAX_OWNER_DEVICES) return json({ error: `You can turn this on for up to ${MAX_OWNER_DEVICES} devices. Turn it off on one first.` }, 400);
    const clean = { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
    sql.exec('INSERT OR REPLACE INTO owner_push (endpoint, sub, created) VALUES (?, ?, ?)', sub.endpoint, JSON.stringify(clean), now);
  }
  if (body.action === 'notify_off' && typeof body.endpoint === 'string') sql.exec('DELETE FROM owner_push WHERE endpoint = ?', body.endpoint);
  let tested = null;
  if (body.action === 'notify_test') {
    tested = await notifyOwner(sql, hooks, { title: '✉️ Test: new messages will look like this', body: 'Contact form notifications are working on this device.', tag: 'gmp-inbox-test', url: 'inbox/' }, body.endpoint);
  }
  if (body.action === 'backup_key') return json({ ok: true, key: backupKey(sql) });
  if (body.action === 'backup_download') return json({ ok: true, backup: await makeBackup(sql) });
  if (body.action === 'restore') {
    const r = await restoreBackup(sql, body.backup, body.key, hooks.transact);
    return json(r, r.error ? 400 : 200);
  }
  if (body.action === 'delete' && Number.isInteger(body.id)) sql.exec('DELETE FROM messages WHERE id = ?', body.id);
  if (body.action === 'status' && Number.isInteger(body.id) && STATUSES.includes(body.status)) sql.exec('UPDATE messages SET status = ? WHERE id = ?', body.status, body.id);
  if (body.action === 'problem_clear' && typeof body.sig === 'string') sql.exec('DELETE FROM problems WHERE sig = ?', body.sig);
  if (body.action === 'problems_clear') sql.exec('DELETE FROM problems');
  if (body.action === 'unsubscribe' && typeof body.email === 'string') sql.exec('DELETE FROM newsletter WHERE email = ?', body.email.toLowerCase());

  return json({
    ok: true,
    messages: sql.exec('SELECT id, created, name, email, phone, contact_method AS contactMethod, topic, body, status FROM messages ORDER BY id DESC LIMIT 500').toArray(),
    problems: sql.exec('SELECT sig, message, stack, page, browser, first, last, count FROM problems ORDER BY last DESC').toArray(),
    subscribers: sql.exec('SELECT email, created FROM newsletter ORDER BY created DESC').toArray(),
    notify: {
      devices: sql.exec('SELECT endpoint FROM owner_push').toArray().map((r) => r.endpoint),
      vapidPublicKey: hooks.vapidPublicKey ? await hooks.vapidPublicKey() : null,
      tested,
    },
  });
}

/** Push a notification to the owner's devices (or one device). Returns how many got it. */
async function notifyOwner(sql, hooks, payload, onlyEndpoint) {
  if (!hooks.push) return 0;
  const rows = sql.exec('SELECT endpoint, sub FROM owner_push').toArray().filter((r) => !onlyEndpoint || r.endpoint === onlyEndpoint);
  let sent = 0;
  await Promise.all(rows.map(async (r) => {
    try {
      const res = await hooks.push(JSON.parse(r.sub), { ...payload, time: Date.now() });
      if (res.gone) sql.exec('DELETE FROM owner_push WHERE endpoint = ?', r.endpoint);
      if (res.ok) sent += 1;
    } catch (e) { console.warn('owner push', e.message); }
  }));
  return sent;
}
