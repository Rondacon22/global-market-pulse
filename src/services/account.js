/**
 * Accounts: keeps a person's watchlist, custom alerts, saved routes and settings
 * the same on every device they sign in on. Talks to /api/account/* on the alert server.
 *
 * - The session (username, token, revision) is kept in this browser's storage.
 * - Changes are saved about a second after they happen.
 * - Other devices' changes are picked up when the dashboard opens, when it comes back
 *   into view, and every few minutes.
 * - If two devices change things at the same time, the lists are combined.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { load, save } from '../utils/storage';

const KEY = 'account';
const SAVE_DELAY = 1200;
const PULL_EVERY = 5 * 60 * 1000;

export function accountApi(server) {
  return async function call(action, body) {
    if (!server) throw Object.assign(new Error('Accounts need the alert server, which isn’t set up for this site.'), { offline: true });
    let res;
    try {
      res = await fetch(`${server}/api/account/${action}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw Object.assign(new Error('Can’t reach the server. Check your connection and try again.'), { offline: true });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 409) throw Object.assign(new Error(data.error || `Something went wrong (error ${res.status}).`), { status: res.status, field: data.field, signedOut: data.signedOut });
    return { status: res.status, ...data };
  };
}

/* ----------------------------- data & merging ----------------------------- */

const uniq = (a) => [...new Set(a)];
const byId = (first, second) => {
  const m = new Map();
  [...first, ...second].forEach((x) => { if (x && x.id != null && !m.has(x.id)) m.set(x.id, x); });
  return [...m.values()];
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const strings = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);

/** The parts of the dashboard state that follow the account. */
export function pack({ watchlist, rules, savedRoutes, notifyPrefs, theme, palette }) {
  const { enabled, ...notify } = notifyPrefs || {}; // turning phone alerts on is per device
  return { v: 1, watchlist, rules, savedRoutes, notify, theme, palette };
}

/** Defensive copy of saved data (anything malformed is dropped, not applied). */
export function clean(d) {
  if (!isObj(d)) return {};
  const out = {};
  if (isObj(d.watchlist)) out.watchlist = { countries: uniq(strings(d.watchlist.countries)), sectors: uniq(strings(d.watchlist.sectors)) };
  if (Array.isArray(d.rules)) out.rules = d.rules.filter((r) => isObj(r) && r.id != null);
  if (Array.isArray(d.savedRoutes)) out.savedRoutes = d.savedRoutes.filter((r) => isObj(r) && r.id != null);
  if (isObj(d.notify)) out.notify = d.notify;
  if (d.theme === 'dark' || d.theme === 'light') out.theme = d.theme;
  if (typeof d.palette === 'string') out.palette = d.palette;
  return out;
}

/**
 * Combine two copies. Lists are joined (`primary` first); settings come from `primary`.
 * `skip` removes items from `secondary` that are just the starter examples.
 */
export function merge(primary, secondary, skip = {}) {
  const p = clean(primary);
  const s = clean(secondary);
  const not = (list, ids) => list.filter((x) => !(ids || []).includes(typeof x === 'string' ? x : x.id));
  const pw = p.watchlist || { countries: [], sectors: [] };
  const sw = s.watchlist || { countries: [], sectors: [] };
  return {
    v: 1,
    watchlist: {
      countries: uniq([...pw.countries, ...not(sw.countries, skip.countries)]),
      sectors: uniq([...pw.sectors, ...not(sw.sectors, skip.sectors)]),
    },
    rules: byId(p.rules || [], not(s.rules || [], skip.rules)),
    savedRoutes: byId(p.savedRoutes || [], not(s.savedRoutes || [], skip.routes)),
    notify: p.notify || s.notify,
    theme: p.theme || s.theme,
    palette: p.palette || s.palette,
  };
}

/** Same data always gives the same text (sorted keys), so copies can be compared safely. */
export function canon(x) {
  if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
  if (isObj(x)) return `{${Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
  return JSON.stringify(x ?? null);
}
const norm = (data) => canon(clean(data));

/* --------------------------------- hook ---------------------------------- */

/**
 * @param {object} o
 * @param {string} o.server  alert server URL
 * @param {object} o.values  current { watchlist, rules, savedRoutes, notifyPrefs, theme, palette }
 * @param {(data) => void} o.apply  puts saved data into the dashboard
 * @param {object} o.starter ids of the starter examples (not copied into an account on sign-in)
 */
export function useAccount({ server, values, apply, starter }) {
  const call = useRef(accountApi(server)).current;
  const [session, setSession] = useState(() => load(KEY, null)); // { username, token, rev, syncedAt }
  const [status, setStatus] = useState(session ? 'syncing' : 'signed-out'); // signed-out | syncing | saved | offline | error
  const [message, setMessage] = useState('');
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const packed = norm(pack(values));
  const packedRef = useRef(packed);
  packedRef.current = packed;
  const savedJson = useRef(null); // what the account holds, as far as this device knows
  const applyRef = useRef(apply);
  applyRef.current = apply;

  const updateSession = useCallback((next) => {
    setSession(next);
    sessionRef.current = next;
    save(KEY, next);
  }, []);

  const signedOutLocally = useCallback((note) => {
    updateSession(null);
    savedJson.current = null;
    setStatus('signed-out');
    setMessage(note || '');
  }, [updateSession]);

  /** Put data from the account into the dashboard without saving it back. */
  const applyData = useCallback((data) => {
    applyRef.current(clean(data));
    savedJson.current = norm(data);
  }, []);

  const handleError = useCallback((e) => {
    if (e.signedOut) signedOutLocally('You were signed out on this device (the password was changed or the account was removed). Please sign in again.');
    else if (e.offline) setStatus('offline');
    else { setStatus('error'); setMessage(e.message); }
  }, [signedOutLocally]);

  // ---- pull changes made on other devices ----
  const pull = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const r = await call('me', { token: s.token });
      const pending = savedJson.current != null && packedRef.current !== savedJson.current;
      if (pending) { pushRef.current(); return; } // this device has unsaved changes: save (and merge if needed)
      if (r.rev > s.rev || savedJson.current == null) {
        if (r.data) { applyData(r.data); setStatus('saved'); } else { savedJson.current = ''; setStatus('syncing'); } // nothing saved yet: upload
        updateSession({ ...s, rev: r.rev, syncedAt: Date.now() });
      } else {
        setStatus(packedRef.current === savedJson.current ? 'saved' : 'syncing');
      }
      setMessage('');
    } catch (e) { handleError(e); }
  }, [applyData, call, handleError, updateSession]);
  const pushRef = useRef(() => {});

  useEffect(() => {
    if (!session) return undefined;
    pull();
    const onVisible = () => { if (document.visibilityState === 'visible') pull(); };
    const onOnline = () => pull();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    const id = setInterval(pull, PULL_EVERY);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onOnline); clearInterval(id); };
  }, [session?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- save local changes ----
  const pushNow = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const json = packedRef.current;
    if (json === savedJson.current) { setStatus('saved'); return; }
    setStatus('syncing');
    try {
      const r = await call('save', { token: s.token, baseRev: s.rev, data: JSON.parse(json) });
      if (r.status === 409) {
        // Another device saved first: combine both, then save the result.
        const merged = merge(JSON.parse(packedRef.current), r.data);
        applyData(r.data);
        applyRef.current(merged);
        if (norm(merged) === savedJson.current) {
          // The other device's copy already has everything: nothing left to save.
          updateSession({ ...s, rev: r.rev, syncedAt: Date.now() });
          setStatus('saved');
        } else {
          updateSession({ ...s, rev: r.rev }); // the change triggers another save from the new revision
        }
        return;
      }
      savedJson.current = json;
      updateSession({ ...s, rev: r.rev, syncedAt: Date.now() });
      setStatus('saved');
      setMessage('');
    } catch (e) { handleError(e); }
  }, [applyData, call, handleError, updateSession]);
  pushRef.current = pushNow;

  // Whenever this device matches the account, say so (covers every path that ends in sync).
  useEffect(() => {
    if (session && status === 'syncing' && savedJson.current !== null && packed === savedJson.current) setStatus('saved');
  }, [packed, session, status]);

  useEffect(() => {
    if (!session || savedJson.current === null || packed === savedJson.current) return undefined;
    const t = setTimeout(pushNow, SAVE_DELAY);
    return () => clearTimeout(t);
  }, [packed, session, pushNow, status]);

  // ---- sign in / up / recover ----
  const begin = useCallback((r) => {
    const local = JSON.parse(packedRef.current || '{}');
    if (r.rev > 0 && r.data) {
      // Existing account: its data, plus anything this device added (not the starter examples).
      const merged = merge(r.data, local, starter);
      applyData(r.data);
      applyRef.current(merged);
    } else {
      savedJson.current = ''; // new account: upload this device's data
    }
    updateSession({ username: r.username, token: r.token, rev: r.rev, syncedAt: Date.now() });
    setStatus('syncing');
    setMessage('');
  }, [applyData, starter, updateSession]);

  const signIn = useCallback(async (username, password) => { begin(await call('login', { username, password })); }, [begin, call]);
  const signUp = useCallback(async (username, password) => {
    const r = await call('signup', { username, password });
    begin(r);
    return r.recoveryCode;
  }, [begin, call]);
  const recover = useCallback(async (username, recoveryCode, password) => {
    const r = await call('recover', { username, recoveryCode, password });
    begin(r);
    return r.recoveryCode;
  }, [begin, call]);
  const signOut = useCallback(async () => {
    const s = sessionRef.current;
    if (s && packedRef.current !== savedJson.current) await pushNow();
    if (s) call('logout', { token: s.token }).catch(() => {});
    signedOutLocally('');
  }, [call, pushNow, signedOutLocally]);
  const changePassword = useCallback(async (current, password) => {
    await call('password', { token: sessionRef.current.token, current, password });
  }, [call]);
  const deleteAccount = useCallback(async (password) => {
    await call('delete', { token: sessionRef.current.token, password });
    signedOutLocally('Your account and everything saved in it were deleted. This device keeps its own copy.');
  }, [call, signedOutLocally]);

  return {
    available: Boolean(server),
    username: session?.username || null,
    status,
    message,
    syncedAt: session?.syncedAt || null,
    syncNow: () => (packedRef.current !== savedJson.current ? pushNow() : pull()),
    signIn, signUp, recover, signOut, changePassword, deleteAccount,
  };
}
