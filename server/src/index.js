/**
 * Global Market Pulse — alert server (Cloudflare Worker + Durable Object).
 *
 * One Durable Object ("global") is the authoritative market:
 *  - runs the same deterministic simulator as the web app, one tick per minute,
 *    driven by Durable Object alarms (plus a cron safety net)
 *  - stores a compact checkpoint per tick (SQLite) so browsers can sync instantly
 *  - evaluates the built-in alert rules + each device's custom rules
 *  - sends Web Push notifications so phones are alerted even when the app is closed
 *
 * HTTP API (all JSON, CORS-restricted to ALLOWED_ORIGINS):
 *   GET  /api/sync         checkpoint + current tick + VAPID public key
 *   GET  /api/health       status
 *   POST /api/subscribe    { subscription, prefs, watchlist, rules }
 *   POST /api/unsubscribe  { endpoint }
 *   POST /api/test         { endpoint }  → sends a test push to that device
 */
import { DurableObject } from 'cloudflare:workers';
import { MarketSimulator, WARMUP, HISTORY_DAYS, wallTick, tickStartMs, TICK_MS, EPOCH, CHECKPOINT_VERSION } from '../../src/engine/simulator.js';
import { AlertEngine, SEVERITY, CUSTOM_METRIC_BY_ID, fmtChange } from '../../src/engine/alertEngine.js';
import { COUNTRY_BY_ISO3, flagEmoji } from '../../src/data/countries.js';
import { NODE_BY_ID, MODE_BY_ID } from '../../src/data/logistics.js';
import { sendPush, b64urlEncode } from './webpush.js';
import { paceAlerts, summaryAfter } from '../../src/engine/pace.js';
import { handleInbox, initInboxTables } from './inbox.js';
import { handleAccounts, initAccountTables } from './accounts.js';
import { handleChat } from './chat.js';
import { initBackupTables, makeBackup, verifyGithubToken } from './backup.js';

// Free assistant: one request per question. Keeps one visitor from using up the shared free daily allowance.
const CHAT_PER_IP_PER_HOUR = 30;

const KEEP_CHECKPOINTS = WARMUP + 60; // enough for any browser to rebuild a full year
const ALERT_HISTORY = 31; // longest alert lookback is 30 ticks
const STEPS_PER_RUN = 10; // keep each invocation's CPU small (free plan)
const PUSHES_PER_RUN = 6;
const MAX_SUBSCRIPTIONS = 5000;
const QUEUE_MAX_AGE_MS = 15 * 60 * 1000;
const PUSH_HOSTS = [
  /(^|\.)fcm\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

/* ------------------------------ Worker ------------------------------ */

function allowedOrigin(req, env) {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  // An entry may hold one * (e.g. https://global-market-pulse*.pages.dev) for the
  // Cloudflare Pages copy of the site and its preview addresses.
  const match = (entry) => (entry.includes('*')
    ? new RegExp(`^${entry.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9.-]*')}$`).test(origin)
    : entry === origin);
  return list.some(match) ? origin : null;
}

function withCors(res, origin) {
  const r = new Response(res.body, res);
  if (origin) {
    r.headers.set('Access-Control-Allow-Origin', origin);
    r.headers.set('Vary', 'Origin');
  }
  return r;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origin = allowedOrigin(req, env);
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: origin ? 204 : 403,
        headers: origin ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'content-type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        } : {},
      });
    }
    if (!url.pathname.startsWith('/api/')) {
      return new Response('Global Market Pulse alert server. See /api/health.\n', { headers: { 'content-type': 'text/plain' } });
    }
    // Browsers from other sites may not change subscriptions.
    if (req.method === 'POST' && req.headers.get('Origin') && !origin) {
      return new Response(JSON.stringify({ error: 'origin not allowed' }), { status: 403, headers: { 'content-type': 'application/json' } });
    }
    const stub = env.MARKET.get(env.MARKET.idFromName('global'));
    if (url.pathname === '/api/chat') {
      if (req.method !== 'POST') return withCors(new Response('Method not allowed', { status: 405 }), origin);
      if (!origin) return new Response(JSON.stringify({ error: 'origin not allowed' }), { status: 403, headers: { 'content-type': 'application/json' } });
      const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
      const checkQuota = async () => (await stub.fetch('https://internal/internal/chat-quota', { method: 'POST', body: JSON.stringify({ ip }) })).json();
      const out = await handleChat(req, env, checkQuota);
      if (out instanceof Response) return withCors(out, origin);
      ctx.waitUntil(out.done);
      return withCors(out.response, origin);
    }
    const res = await stub.fetch(req);
    return withCors(res, origin);
  },

  // Safety net: make sure the market alarm is always scheduled.
  async scheduled(_event, env) {
    const stub = env.MARKET.get(env.MARKET.idFromName('global'));
    await stub.fetch('https://internal/api/ping', { method: 'POST' });
  },
};

/* --------------------------- Durable Object -------------------------- */

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

function isB64url(s, min, max) {
  return typeof s === 'string' && s.length >= min && s.length <= max && /^[A-Za-z0-9_-]+={0,2}$/.test(s);
}

export class Market extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS checkpoints (tick INTEGER PRIMARY KEY, data TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS quota (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL, payload TEXT NOT NULL, urgency TEXT NOT NULL, created INTEGER NOT NULL)`);
    initInboxTables(this.sql);
    initAccountTables(this.sql);
    initBackupTables(this.sql);
    this.sim = null;
    this.engine = new AlertEngine();
    this.vapid = null;
  }

  /**
   * VAPID key pair used to sign pushes. Taken from env if both halves are set,
   * otherwise generated once and kept in this object's storage (no secret to manage).
   */
  async vapidKeys() {
    if (this.vapid) return this.vapid;
    const subject = this.env.VAPID_SUBJECT || 'https://example.com';
    if (this.env.VAPID_PUBLIC_KEY && this.env.VAPID_PRIVATE_KEY) {
      this.vapid = { publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY, subject };
      return this.vapid;
    }
    let stored = await this.ctx.storage.get('vapid');
    if (!stored) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
      const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
      stored = { publicKey: b64urlEncode(pub), privateKey: jwk.d };
      await this.ctx.storage.put('vapid', stored);
    }
    this.vapid = { ...stored, subject };
    return this.vapid;
  }

  /* ---------- market state ---------- */

  load() {
    if (this.sim) return;
    const rows = this.sql.exec('SELECT data FROM checkpoints ORDER BY tick DESC LIMIT ?', ALERT_HISTORY)
      .toArray().reverse().map((r) => JSON.parse(r.data));
    if (rows.length && rows[rows.length - 1].v !== CHECKPOINT_VERSION) {
      // Simulation rules changed (e.g. weather added): start a fresh market history.
      this.sql.exec('DELETE FROM checkpoints');
      rows.length = 0;
    }
    if (!rows.length) {
      // First boot: fresh conditions one warm-up period ago; alarms catch up to now in small steps.
      const start = wallTick() - WARMUP;
      this.sim = new MarketSimulator({ baselineTick: start, tick: start, historyCap: ALERT_HISTORY });
      this.saveCheckpoint();
      return;
    }
    this.sim = new MarketSimulator({ checkpoint: rows[0], tick: rows[0].t, historyCap: ALERT_HISTORY });
    this.sim.loadFromCheckpoints(rows);
    // Warm the alert engine silently so restarts don't re-send active alerts.
    for (let i = 0; i < this.sim.length; i += 1) this.engine.evaluate(this.sim, i, 0);
  }

  saveCheckpoint() {
    this.sql.exec('INSERT OR REPLACE INTO checkpoints (tick, data) VALUES (?, ?)', this.sim.tick, JSON.stringify(this.sim.checkpoint()));
  }

  async ensureAlarm(soon = false) {
    const current = await this.ctx.storage.getAlarm();
    // Re-arm if missing or overdue (e.g. after a restart or a failed run).
    if (current == null || soon || current < Date.now() - 10_000) await this.ctx.storage.setAlarm(Date.now() + (soon ? 500 : 1000));
  }

  async alarm() {
    this.load();
    const sim = this.sim;
    const steps = Math.min(STEPS_PER_RUN, wallTick() - sim.tick);
    for (let k = 0; k < steps; k += 1) {
      sim.step();
      this.saveCheckpoint();
      const raised = this.engine.evaluate(sim, sim.length - 1, tickStartMs(sim.tick));
      // Only notify for the current minute; catch-up ticks (after downtime) stay silent.
      if (wallTick() - sim.tick <= 1) this.dispatch(raised);
    }
    if (steps > 0) this.sql.exec('DELETE FROM checkpoints WHERE tick < ?', sim.tick - KEEP_CHECKPOINTS);
    await this.drainQueue(PUSHES_PER_RUN);

    const pending = this.sql.exec('SELECT COUNT(*) AS n FROM queue').one().n;
    const behind = wallTick() > sim.tick;
    await this.ctx.storage.setAlarm(behind || pending ? Date.now() + 1000 : tickStartMs(sim.tick + 1) + 2000);
  }

  /* ---------- notifications ---------- */

  dispatch(raised) {
    const sim = this.sim;
    const idx = sim.length - 1;
    const t = tickStartMs(sim.tick);
    const subs = this.sql.exec('SELECT endpoint, data FROM subs').toArray();
    // Re-plan saved routes only when conditions change (or every 6 minutes) to keep CPU low.
    const sig = `${sim.weatherSeq}:${sim.disruptionSeq}`;
    const checkRoutes = sig !== this.routeSig || sim.tick % 6 === 0;
    this.routeSig = sig;
    let routeBudget = 6; // saved-route checks per minute; the rest wait for the next round
    subs.forEach(({ endpoint, data }) => {
      const sub = JSON.parse(data);
      const p = sub.prefs;
      const min = SEVERITY[p.minSeverity]?.rank ?? 2;
      const list = raised.filter((a) => SEVERITY[a.severity].rank >= min && (!p.watchedOnly || sub.watchlist.includes(a.iso3)));

      if (p.custom && sub.rules.length) {
        const eng = new AlertEngine();
        eng.customState = new Map(Object.entries(sub.cs || {}));
        list.push(...eng.evaluateCustom(sim, idx, sub.rules, t));
        const cs = Object.fromEntries(eng.customState);
        if (JSON.stringify(cs) !== JSON.stringify(sub.cs || {})) {
          sub.cs = cs;
          this.sql.exec('UPDATE subs SET data = ? WHERE endpoint = ?', JSON.stringify(sub), endpoint);
        }
      }
      if (checkRoutes && sub.routes?.length && routeBudget > 0) {
        routeBudget -= sub.routes.length;
        const eng = new AlertEngine();
        eng.routeState = new Map(Object.entries(sub.rs || {}));
        list.push(...eng.evaluateRoutes(sim, t, sub.routes));
        const rs = Object.fromEntries(eng.routeState);
        if (JSON.stringify(rs) !== JSON.stringify(sub.rs || {})) {
          sub.rs = rs;
          this.sql.exec('UPDATE subs SET data = ? WHERE endpoint = ?', JSON.stringify(sub), endpoint);
        }
      }
      // Calm mode: at most one non-urgent push every 15 minutes (see engine/pace.js).
      const paced = paceAlerts(list, { pace: p.pace, lastAt: sub.lastPush || 0, now: Date.now() });
      if (paced.lastAt !== (sub.lastPush || 0)) {
        sub.lastPush = paced.lastAt;
        this.sql.exec('UPDATE subs SET data = ? WHERE endpoint = ?', JSON.stringify(sub), endpoint);
      }
      buildPayloads(paced.list, p).forEach(({ payload, urgency }) => {
        this.sql.exec('INSERT INTO queue (endpoint, payload, urgency, created) VALUES (?, ?, ?, ?)', endpoint, JSON.stringify(payload), urgency, Date.now());
      });
    });
  }

  async drainQueue(limit) {
    this.sql.exec('DELETE FROM queue WHERE created < ?', Date.now() - QUEUE_MAX_AGE_MS);
    const items = this.sql.exec('SELECT id, endpoint, payload, urgency FROM queue ORDER BY id LIMIT ?', limit).toArray();
    for (const item of items) {
      this.sql.exec('DELETE FROM queue WHERE id = ?', item.id);
      const row = this.sql.exec('SELECT data FROM subs WHERE endpoint = ?', item.endpoint).toArray()[0];
      if (!row) continue;
      const sub = JSON.parse(row.data);
      try {
        // eslint-disable-next-line no-await-in-loop
        const r = await sendPush(sub.subscription, JSON.parse(item.payload), await this.vapidKeys(), { urgency: item.urgency, ttl: 3600 });
        if (r.gone) this.sql.exec('DELETE FROM subs WHERE endpoint = ?', item.endpoint);
        else if (!r.ok) console.warn('push failed', r.status, new URL(item.endpoint).host);
      } catch (e) {
        console.warn('push error', e.message);
      }
    }
  }

  /* ---------- HTTP ---------- */

  async fetch(req) {
    const { pathname } = new URL(req.url);
    this.load();
    await this.ensureAlarm();

    if (req.method === 'GET' && pathname === '/api/sync') {
      const behind = wallTick() - this.sim.tick;
      const row = this.sql.exec('SELECT data FROM checkpoints WHERE tick <= ? ORDER BY tick DESC LIMIT 1', this.sim.tick - WARMUP).toArray()[0];
      if (behind > 3 || !row) return json({ error: 'warming up', behind }, 503);
      return json({
        tick: this.sim.tick,
        epoch: EPOCH,
        tickMs: TICK_MS,
        historyDays: HISTORY_DAYS,
        checkpoint: JSON.parse(row.data),
        vapidPublicKey: (await this.vapidKeys()).publicKey,
      });
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      return json({
        ok: true,
        tick: this.sim.tick,
        behind: wallTick() - this.sim.tick,
        subscribers: this.sql.exec('SELECT COUNT(*) AS n FROM subs').one().n,
        queued: this.sql.exec('SELECT COUNT(*) AS n FROM queue').one().n,
        activeAlerts: this.engine.activeAlerts().length,
      });
    }

    if (req.method === 'POST' && pathname === '/api/ping') return json({ ok: true });

    // The weekly backup workflow on GitHub (verified by GitHub's own signed token).
    if (req.method === 'GET' && pathname === '/api/backup') {
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      if (!(await verifyGithubToken(token, this.env))) return json({ error: 'not allowed' }, 403);
      return json(await makeBackup(this.sql));
    }

    const inbox = await handleInbox(this.sql, req, pathname, {
      checkEndpoint: (endpoint) => {
        try {
          const u = new URL(endpoint);
          if (this.env.DEV_ALLOW_ANY_ENDPOINT === '1') return null;
          return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname)) ? null : 'This browser’s notification service is not supported.';
        } catch { return 'This browser did not provide a valid notification address.'; }
      },
      push: async (subscription, payload) => sendPush(subscription, payload, await this.vapidKeys(), { urgency: 'high', ttl: 86400 }),
      vapidPublicKey: async () => (await this.vapidKeys()).publicKey,
      transact: (fn) => this.ctx.storage.transactionSync(fn),
    });
    if (inbox) return inbox;

    const account = await handleAccounts(this.sql, req, pathname);
    if (account) return account;

    // Internal (Worker → Durable Object only): rate limits for the AI assistant.
    if (req.method === 'POST' && pathname === '/internal/chat-quota') {
      const { ip } = await req.json();
      const now = Date.now();
      const hour = Math.floor(now / 3_600_000);
      this.sql.exec('DELETE FROM quota WHERE exp < ?', now);
      const bump = (k, exp) => this.sql.exec('INSERT INTO quota (k, n, exp) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n', k, exp).one().n;
      const perIp = bump(`ip:${ip}:${hour}`, (hour + 1) * 3_600_000);
      if (perIp > CHAT_PER_IP_PER_HOUR) return json({ ok: false, retryAfter: Math.ceil(((hour + 1) * 3_600_000 - now) / 1000) });
      return json({ ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/subscribe') {
      let body;
      try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }
      const clean = this.validateSubscription(body);
      if (clean.error) return json({ error: clean.error }, 400);
      const existing = this.sql.exec('SELECT data FROM subs WHERE endpoint = ?', clean.subscription.endpoint).toArray()[0];
      if (!existing && this.sql.exec('SELECT COUNT(*) AS n FROM subs').one().n >= MAX_SUBSCRIPTIONS) {
        return json({ error: 'subscriber limit reached' }, 503);
      }
      // Rules already true right now were shown in the app, so start them as "already notified".
      const eng = new AlertEngine();
      const prev = existing ? JSON.parse(existing.data) : null;
      if (prev?.cs) eng.customState = new Map(Object.entries(prev.cs));
      eng.evaluateCustom(this.sim, this.sim.length - 1, clean.rules, Date.now());
      // Keep existing saved-route state; new routes start from their current best path (no alert).
      const keepRs = Object.fromEntries(Object.entries(prev?.rs || {}).filter(([id]) => clean.routes.some((r) => r.id === id)));
      eng.routeState = new Map(Object.entries(keepRs));
      eng.evaluateRoutes(this.sim, Date.now(), clean.routes.filter((r) => !keepRs[r.id]));
      const sub = { ...clean, cs: Object.fromEntries(eng.customState), rs: Object.fromEntries(eng.routeState), lastTest: prev?.lastTest || 0 };
      this.sql.exec('INSERT OR REPLACE INTO subs (endpoint, data, updated) VALUES (?, ?, ?)', clean.subscription.endpoint, JSON.stringify(sub), Date.now());
      return json({ ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/unsubscribe') {
      let body;
      try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }
      if (typeof body?.endpoint === 'string') this.sql.exec('DELETE FROM subs WHERE endpoint = ?', body.endpoint);
      return json({ ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/test') {
      let body;
      try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }
      const row = typeof body?.endpoint === 'string' && this.sql.exec('SELECT data FROM subs WHERE endpoint = ?', body.endpoint).toArray()[0];
      if (!row) return json({ error: 'unknown subscription' }, 404);
      const sub = JSON.parse(row.data);
      if (Date.now() - (sub.lastTest || 0) < 20_000) return json({ error: 'wait a few seconds' }, 429);
      sub.lastTest = Date.now();
      this.sql.exec('UPDATE subs SET data = ? WHERE endpoint = ?', JSON.stringify(sub), body.endpoint);
      const r = await sendPush(sub.subscription, {
        title: '🟢 Global Market Pulse',
        body: 'Test from the alert server. You will get alerts like this even when the app is closed.',
        tag: 'gmp-test',
        tab: 'alerts',
        vibrate: sub.prefs.vibrate,
      }, await this.vapidKeys(), { ttl: 300 });
      if (r.gone) this.sql.exec('DELETE FROM subs WHERE endpoint = ?', body.endpoint);
      return json({ ok: r.ok, status: r.status }, r.ok ? 200 : 502);
    }

    return json({ error: 'not found' }, 404);
  }

  validateSubscription(body) {
    const s = body?.subscription;
    if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1024) return { error: 'missing endpoint' };
    let host;
    try {
      const u = new URL(s.endpoint);
      if (u.protocol !== 'https:' && this.env.DEV_ALLOW_ANY_ENDPOINT !== '1') return { error: 'endpoint must be https' };
      host = u.hostname;
    } catch { return { error: 'bad endpoint' }; }
    if (this.env.DEV_ALLOW_ANY_ENDPOINT !== '1' && !PUSH_HOSTS.some((re) => re.test(host))) return { error: 'unsupported push service' };
    if (!isB64url(s.keys?.p256dh, 80, 100) || !isB64url(s.keys?.auth, 16, 30)) return { error: 'bad keys' };

    const p = body.prefs || {};
    const prefs = {
      minSeverity: SEVERITY[p.minSeverity] ? p.minSeverity : 'warning',
      watchedOnly: Boolean(p.watchedOnly),
      custom: p.custom !== false,
      vibrate: p.vibrate !== false,
      pace: p.pace === 'every' ? 'every' : 'calm',
    };
    const watchlist = (Array.isArray(body.watchlist) ? body.watchlist : []).filter((iso) => COUNTRY_BY_ISO3[iso]).slice(0, 60);
    const rules = (Array.isArray(body.rules) ? body.rules : []).slice(0, 25).filter((r) => r
      && typeof r.id === 'string' && r.id.length <= 40
      && (r.iso3 === 'ANY' || COUNTRY_BY_ISO3[r.iso3])
      && CUSTOM_METRIC_BY_ID[r.metric]
      && (r.op === 'below' || r.op === 'above')
      && Number.isFinite(Number(r.threshold)))
      .map((r) => ({
        id: r.id,
        name: String(r.name || '').slice(0, 120),
        iso3: r.iso3,
        metric: r.metric,
        op: r.op,
        threshold: Number(r.threshold),
        severity: SEVERITY[r.severity] ? r.severity : 'warning',
        enabled: true,
      }));
    const routes = (Array.isArray(body.routes) ? body.routes : []).slice(0, 5).filter((r) => r
      && typeof r.id === 'string' && r.id.length <= 40 && NODE_BY_ID[r.from] && NODE_BY_ID[r.to] && r.from !== r.to && MODE_BY_ID[r.mode])
      .map(({ id, from, to, mode }) => ({ id, from, to, mode }));
    return { subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, prefs, watchlist, rules, routes };
  }
}

/** Same presentation as the in-app notifications; more than 3 collapse into a summary. */
function buildPayloads(list, prefs) {
  if (!list.length) return [];
  const rank = (a) => SEVERITY[a.severity].rank + (a.custom ? 10 : 0);
  const sorted = list.slice().sort((a, b) => rank(b) - rank(a));
  const urgencyOf = (a) => (a.severity === 'critical' ? 'high' : 'normal');
  if (sorted.length > summaryAfter(prefs.pace)) {
    const top = sorted[0];
    const places = [...new Set(sorted.map((a) => a.location))];
    return [{
      urgency: urgencyOf(top),
      payload: {
        title: `${SEVERITY[top.severity].emoji} ${sorted.length} new market alerts`,
        body: `${places.slice(0, 4).join(', ')}${places.length > 4 ? ` +${places.length - 4} more` : ''}. Top: ${top.location} ${top.metric} ${fmtChange(top.change, top.unit)}.`,
        tag: 'gmp-summary',
        iso3: top.category === 'route' ? undefined : top.iso3,
        tab: top.category === 'route' ? 'routes' : 'alerts',
        severity: top.severity,
        vibrate: prefs.vibrate,
        time: top.time,
      },
    }];
  }
  return sorted.map((a) => {
    const meta = COUNTRY_BY_ISO3[a.iso3];
    const sev = SEVERITY[a.severity];
    const flag = a.flag || (meta ? flagEmoji(meta.iso2) : '');
    return {
      urgency: urgencyOf(a),
      payload: {
        title: `${sev.emoji} ${sev.label}: ${flag ? `${flag} ` : ''}${a.location}`,
        body: a.weather || a.category === 'route' ? a.message : `${a.metric} ${fmtChange(a.change, a.unit)}${a.window !== 'now' ? ` in ${a.window}` : ''}. ${a.message}`,
        tag: a.key,
        iso3: a.category === 'route' ? undefined : a.iso3,
        tab: a.category === 'route' ? 'routes' : undefined,
        severity: a.severity,
        vibrate: prefs.vibrate,
        time: a.time,
      },
    };
  });
}
