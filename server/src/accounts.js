/**
 * Accounts: username + password, so a person's watchlist, custom alerts, saved
 * routes and settings follow them between devices. No email address needed.
 *
 * - Passwords and recovery codes are stored only as salted PBKDF2-SHA-256 hashes.
 * - Sign-in returns a random session token; only its SHA-256 hash is stored.
 * - Each account gets a one-time recovery code at sign-up for a forgotten password.
 * - Saved data is one small JSON document per account with a revision number;
 *   a save based on an old revision is refused (409) so the device can merge first.
 *
 * All endpoints are POST with a JSON body (the session token travels in the body),
 * so they work with the server's existing CORS rules.
 */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

const PBKDF2_ITERATIONS = 100_000; // the Workers runtime maximum
const SESSION_IDLE_MS = 180 * 24 * 3600 * 1000; // signed out after 6 months unused
const MAX_SESSIONS = 20; // devices per account
const MAX_DATA_BYTES = 64 * 1024;
const NAME_RE = /^[a-z0-9][a-z0-9_.-]{2,29}$/;

const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pbkdf2(secret, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256));
}
const sha256 = async (s) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Readable recovery code: 16 characters without look-alikes (0/O, 1/I/L), in groups of 4. */
function newRecoveryCode() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(16));
  const s = [...r].map((x) => abc[x % abc.length]).join('');
  return s.match(/.{4}/g).join('-');
}
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function initAccountTables(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL,
    rsalt TEXT NOT NULL, rhash TEXT NOT NULL, created INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL)`);
  sql.exec('CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)');
  sql.exec(`CREATE TABLE IF NOT EXISTS user_data (
    user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL)`);
}

export async function handleAccounts(sql, req, pathname) {
  if (!pathname.startsWith('/api/account/')) return null;
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const action = pathname.slice('/api/account/'.length);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400);

  const now = Date.now();
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  const hour = Math.floor(now / 3_600_000);
  /** Counts an attempt; true when over the hourly limit. */
  const overLimit = (kind, key, limit) => {
    sql.exec('DELETE FROM quota WHERE exp < ?', now);
    const n = sql.exec('INSERT INTO quota (k, n, exp) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n', `acct-${kind}:${key}:${hour}`, (hour + 1) * 3_600_000).one().n;
    return n > limit;
  };
  const tooMany = () => json({ error: 'Too many attempts. Please wait an hour and try again.' }, 429);

  const name = String(body.username ?? '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const checkPassword = (pw) => (pw.length < 8 ? 'Use at least 8 characters.' : pw.length > 200 ? 'That password is too long.' : null);

  const startSession = async (userId) => {
    const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
    sql.exec('INSERT INTO sessions (token, user_id, created, seen) VALUES (?, ?, ?, ?)', await sha256(token), userId, now, now);
    // Keep the newest sessions only.
    sql.exec(`DELETE FROM sessions WHERE user_id = ? AND token NOT IN (
      SELECT token FROM sessions WHERE user_id = ? ORDER BY seen DESC LIMIT ?)`, userId, userId, MAX_SESSIONS);
    return token;
  };
  const loadData = (userId) => {
    const row = sql.exec('SELECT data, rev, updated FROM user_data WHERE user_id = ?', userId).toArray()[0];
    return row ? { data: JSON.parse(row.data), rev: row.rev, updated: row.updated } : { data: null, rev: 0, updated: 0 };
  };
  /** The signed-in user for body.token, or null. */
  const session = async () => {
    if (typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 100) return null;
    const h = await sha256(body.token);
    sql.exec('DELETE FROM sessions WHERE seen < ?', now - SESSION_IDLE_MS);
    const row = sql.exec('SELECT s.user_id AS id, s.seen AS seen, u.name AS name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', h).toArray()[0];
    if (!row) return null;
    if (now - row.seen > 3_600_000) sql.exec('UPDATE sessions SET seen = ? WHERE token = ?', now, h);
    return { id: row.id, name: row.name, tokenHash: h };
  };
  const signedOut = () => json({ error: 'You have been signed out. Please sign in again.', signedOut: true }, 401);

  if (action === 'signup') {
    if (!NAME_RE.test(name)) return json({ error: 'Usernames are 3–30 characters: letters, numbers, dots, dashes or underscores, starting with a letter or number.', field: 'username' }, 400);
    const pwErr = checkPassword(password);
    if (pwErr) return json({ error: pwErr, field: 'password' }, 400);
    if (sql.exec('SELECT 1 FROM users WHERE name = ?', name).toArray().length) return json({ error: 'That username is taken. Try another one.', field: 'username' }, 409);
    // Only real sign-ups count towards the limit (not typos in the form).
    if (overLimit('signup', ip, 5)) return tooMany();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const rsalt = crypto.getRandomValues(new Uint8Array(16));
    const code = newRecoveryCode();
    const id = sql.exec('INSERT INTO users (name, salt, hash, rsalt, rhash, created) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      name, b64(salt), await pbkdf2(password, salt), b64(rsalt), await pbkdf2(normCode(code), rsalt), now).one().id;
    return json({ username: name, token: await startSession(id), recoveryCode: code, ...loadData(id) });
  }

  if (action === 'login') {
    if (overLimit('login-ip', ip, 30) || overLimit('login-name', name, 10)) return tooMany();
    const u = sql.exec('SELECT id, salt, hash FROM users WHERE name = ?', name).toArray()[0];
    // Same work whether or not the user exists, so timing doesn't reveal usernames.
    const h = await pbkdf2(password, u ? unb64(u.salt) : new Uint8Array(16));
    if (!u || !same(h, u.hash)) return json({ error: 'Wrong username or password.' }, 401);
    return json({ username: name, token: await startSession(u.id), ...loadData(u.id) });
  }

  if (action === 'recover') {
    if (overLimit('recover-ip', ip, 10) || overLimit('recover-name', name, 5)) return tooMany();
    const pwErr = checkPassword(password);
    if (pwErr) return json({ error: pwErr, field: 'password' }, 400);
    const u = sql.exec('SELECT id, rsalt, rhash FROM users WHERE name = ?', name).toArray()[0];
    const h = await pbkdf2(normCode(body.recoveryCode), u ? unb64(u.rsalt) : new Uint8Array(16));
    if (!u || !same(h, u.rhash)) return json({ error: 'That username and recovery code don’t match.' }, 401);
    // New password and a new recovery code; every other device is signed out.
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const rsalt = crypto.getRandomValues(new Uint8Array(16));
    const code = newRecoveryCode();
    sql.exec('UPDATE users SET salt = ?, hash = ?, rsalt = ?, rhash = ? WHERE id = ?', b64(salt), await pbkdf2(password, salt), b64(rsalt), await pbkdf2(normCode(code), rsalt), u.id);
    sql.exec('DELETE FROM sessions WHERE user_id = ?', u.id);
    return json({ username: name, token: await startSession(u.id), recoveryCode: code, ...loadData(u.id) });
  }

  // Everything below needs a signed-in session.
  const me = await session();
  if (!me) return signedOut();

  if (action === 'me') return json({ username: me.name, ...loadData(me.id) });

  if (action === 'save') {
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return json({ error: 'Invalid data.' }, 400);
    const text = JSON.stringify(body.data);
    if (text.length > MAX_DATA_BYTES) return json({ error: 'Too much saved data.' }, 413);
    const cur = loadData(me.id);
    // Saved from an older copy: send back the newer one so the device can merge.
    if (Number(body.baseRev) !== cur.rev) return json({ conflict: true, ...cur }, 409);
    const rev = cur.rev + 1;
    sql.exec('INSERT INTO user_data (user_id, data, rev, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated = excluded.updated',
      me.id, text, rev, now);
    return json({ rev, updated: now });
  }

  if (action === 'logout') {
    sql.exec('DELETE FROM sessions WHERE token = ?', me.tokenHash);
    return json({ ok: true });
  }

  if (action === 'password') {
    if (overLimit('password', me.id, 10)) return tooMany();
    const u = sql.exec('SELECT salt, hash FROM users WHERE id = ?', me.id).one();
    if (!same(await pbkdf2(String(body.current ?? ''), unb64(u.salt)), u.hash)) return json({ error: 'Your current password is wrong.', field: 'current' }, 401);
    const pwErr = checkPassword(password);
    if (pwErr) return json({ error: pwErr, field: 'password' }, 400);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    sql.exec('UPDATE users SET salt = ?, hash = ? WHERE id = ?', b64(salt), await pbkdf2(password, salt), me.id);
    // Sign out every other device.
    sql.exec('DELETE FROM sessions WHERE user_id = ? AND token != ?', me.id, me.tokenHash);
    return json({ ok: true });
  }

  if (action === 'delete') {
    if (overLimit('delete', me.id, 10)) return tooMany();
    const u = sql.exec('SELECT salt, hash FROM users WHERE id = ?', me.id).one();
    if (!same(await pbkdf2(password, unb64(u.salt)), u.hash)) return json({ error: 'Wrong password.', field: 'password' }, 401);
    sql.exec('DELETE FROM sessions WHERE user_id = ?', me.id);
    sql.exec('DELETE FROM user_data WHERE user_id = ?', me.id);
    sql.exec('DELETE FROM users WHERE id = ?', me.id);
    return json({ ok: true });
  }

  return json({ error: 'Not found.' }, 404);
}
