/**
 * Backups of everything people have given the site: contact messages, newsletter
 * sign-ups, accounts and their saved settings, alert subscriptions, the inbox
 * password (as its hash) and the owner's notification devices.
 *
 * A backup is a JSON file locked with AES-256-GCM. The key is made once, kept in
 * the server, and shown to the owner in the inbox so they can save it: without the
 * key a backup file is unreadable, which is what lets the weekly copy live on GitHub.
 *
 *   GET /api/backup   Authorization: Bearer <GitHub Actions OIDC token>
 *                     Only this repository's own workflow on the main branch can ask.
 *   Inbox actions (owner password): backup_key, backup_download, restore { backup, key }.
 *   An inbox with no password yet (e.g. after data loss) can also be restored.
 */

const TABLES = ['messages', 'problems', 'newsletter', 'owner', 'owner_push', 'users', 'user_data', 'subs'];
const FORMAT = 'global-market-pulse-backup';
const REPO_ID = '1475828656'; // GitHub id of Rondacon22/global-market-pulse (survives renames)
const AUDIENCE = 'gmp-backup';

const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const unb64url = (s) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

export function initBackupTables(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS backup_key (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
}

/** The backup key as the owner sees it: 43 letters/digits in groups (base64url). */
export function backupKey(sql) {
  const row = sql.exec('SELECT v FROM backup_key WHERE k = ?', 'key').toArray()[0];
  if (row) return row.v;
  const v = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  sql.exec('INSERT INTO backup_key (k, v) VALUES (?, ?)', 'key', v);
  return v;
}

const normKey = (k) => String(k || '').replace(/[\s]/g, '');

async function aesKey(text, usage) {
  const raw = unb64url(normKey(text));
  if (raw.length !== 32) throw new Error('bad key');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [usage]);
}

const tableExists = (sql, t) => sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t).toArray().length > 0;

/** The encrypted backup file (a JSON object). */
export async function makeBackup(sql) {
  const tables = {};
  for (const t of TABLES) if (tableExists(sql, t)) tables[t] = sql.exec(`SELECT * FROM ${t}`).toArray();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify({ tables }));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(backupKey(sql), 'encrypt'), plain);
  return {
    format: FORMAT,
    version: 1,
    created: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(tables).map(([t, rows]) => [t, rows.length])),
    iv: b64(iv),
    data: b64(data),
  };
}

/** Replaces the saved data with a backup. Returns counts, or { error }. */
export async function restoreBackup(sql, backup, key, transact = (fn) => fn()) {
  if (!backup || backup.format !== FORMAT || backup.version !== 1 || typeof backup.iv !== 'string' || typeof backup.data !== 'string') {
    return { error: 'This is not a Global Market Pulse backup file.' };
  }
  let tables;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(backup.iv) }, await aesKey(key, 'decrypt'), unb64(backup.data));
    ({ tables } = JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    return { error: 'The backup key does not match this backup file.' };
  }
  const counts = {};
  try {
    // All or nothing: a failure part-way leaves the saved data as it was.
    transact(() => {
      for (const t of TABLES) {
        if (!Array.isArray(tables?.[t]) || !tableExists(sql, t)) continue;
        const cols = sql.exec(`PRAGMA table_info(${t})`).toArray().map((c) => c.name);
        sql.exec(`DELETE FROM ${t}`);
        for (const row of tables[t]) {
          const use = cols.filter((c) => c in row);
          if (!use.length) continue;
          sql.exec(`INSERT OR REPLACE INTO ${t} (${use.join(', ')}) VALUES (${use.map(() => '?').join(', ')})`, ...use.map((c) => row[c]));
        }
        counts[t] = tables[t].length;
      }
      // Sign-ins from before the backup are not kept; everyone signs in again.
      if (tableExists(sql, 'sessions')) sql.exec('DELETE FROM sessions');
      // Keep using the key that opened this backup, so older backups stay readable.
      sql.exec('INSERT OR REPLACE INTO backup_key (k, v) VALUES (?, ?)', 'key', normKey(key));
    });
  } catch (e) {
    return { error: `The backup could not be restored (${e.message}).` };
  }
  return { ok: true, counts };
}

let jwksCache = null;

/** Checks a GitHub Actions OIDC token: signed by GitHub, for this repository's main branch. */
export async function verifyGithubToken(token, env) {
  try {
    const [h, p, s] = String(token).split('.');
    const header = JSON.parse(new TextDecoder().decode(unb64url(h)));
    const claims = JSON.parse(new TextDecoder().decode(unb64url(p)));
    if (header.alg !== 'RS256') return false;
    const issuer = env.OIDC_ISSUER || 'https://token.actions.githubusercontent.com';
    if (!jwksCache || jwksCache.at < Date.now() - 3_600_000 || !jwksCache.keys.some((k) => k.kid === header.kid)) {
      const res = await fetch(env.OIDC_JWKS || `${issuer}/.well-known/jwks`);
      jwksCache = { at: Date.now(), keys: (await res.json()).keys || [] };
    }
    const jwk = jwksCache.keys.find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64url(s), new TextEncoder().encode(`${h}.${p}`));
    const now = Date.now() / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    return ok && claims.iss === issuer && aud.includes(AUDIENCE)
      && String(claims.repository_id) === (env.BACKUP_REPO_ID || REPO_ID)
      && claims.ref === 'refs/heads/main'
      && claims.exp > now && (claims.nbf ?? 0) <= now + 60;
  } catch {
    return false;
  }
}
