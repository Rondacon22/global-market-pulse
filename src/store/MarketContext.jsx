import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createDataService } from '../services/dataService';
import { AlertEngine } from '../engine/alertEngine';
import { RANGES } from '../engine/metrics';
import { DATA_CONFIG } from '../services/config';
import { load, save } from '../utils/storage';
import { chartTheme } from '../utils/colors';
import { DEFAULT_NOTIFY_PREFS, filterForNotify, notifyAlerts } from '../services/notifications';

const MarketContext = createContext(null);

const DEFAULT_RULES = [
  { id: 'r-default-1', name: "Pakistan's retail sector falls below 2% growth", iso3: 'PAK', metric: 'sector:retail', op: 'below', threshold: 2, severity: 'warning', enabled: true },
];

let ruleSeq = 0;

export function MarketProvider({ children }) {
  const serviceRef = useRef(null);
  const engineRef = useRef(null);
  if (!serviceRef.current) {
    serviceRef.current = createDataService();
    engineRef.current = new AlertEngine();
  }
  const service = serviceRef.current;
  const sim = service.sim;
  const engine = engineRef.current;

  const [version, setVersion] = useState(0);
  const [metric, setMetric] = useState('growth');
  const [sector, setSector] = useState('all');
  const [region, setRegion] = useState('all');
  const [rangeId, setRangeId] = useState('30d');
  const [cursor, setCursor] = useState(null); // null => live (latest)
  const [playing, setPlaying] = useState(false);
  const [theme, setTheme] = useState(() => {
    const stored = load('theme', null);
    if (stored) return stored;
    const attr = document.documentElement.dataset.theme;
    if (attr === 'light' || attr === 'dark') return attr;
    try { return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch { return 'dark'; }
  });
  const [palette, setPalette] = useState(() => load('palette', 'standard'));
  const [selection, setSelection] = useState(null);
  const [watchlist, setWatchlist] = useState(() => load('watchlist', { countries: ['USA', 'PAK', 'IND'], sectors: ['technology'] }));
  const [rules, setRules] = useState(() => load('rules', DEFAULT_RULES));
  const [notifyPrefs, setNotifyPrefs] = useState(() => ({ ...DEFAULT_NOTIFY_PREFS, ...load('notifyPrefs', {}) }));
  const notifyRef = useRef({ prefs: notifyPrefs, watchlist: null });
  const [alerts, setAlerts] = useState([]); // history log, newest first
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [refreshMs, setRefreshMs] = useState(DATA_CONFIG.refreshMs);
  const [nextRefreshAt, setNextRefreshAt] = useState(Date.now() + DATA_CONFIG.refreshMs);
  const [livePaused, setLivePaused] = useState(false);
  const [tab, setTab] = useState('overview');
  const [flyTo, setFlyTo] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(Date.now());
  const rulesRef = useRef(rules);
  rulesRef.current = rules;

  const range = RANGES.find((r) => r.id === rangeId);
  const N = sim.length;
  const windowStart = N - range.days;
  const cursorIdx = cursor == null ? N - 1 : Math.min(N - 1, windowStart + cursor);
  const isLive = cursor == null;

  // Persist preferences.
  useEffect(() => save('theme', theme), [theme]);
  useEffect(() => save('palette', palette), [palette]);
  useEffect(() => save('watchlist', watchlist), [watchlist]);
  useEffect(() => save('rules', rules), [rules]);
  useEffect(() => save('notifyPrefs', notifyPrefs), [notifyPrefs]);
  notifyRef.current = { prefs: notifyPrefs, watchlist };
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const pushToasts = useCallback((list) => {
    const rank = { critical: 3, warning: 2, watch: 1 };
    const show = list
      .filter((a) => a.custom || a.severity !== 'watch')
      .sort((a, b) => Number(b.custom) - Number(a.custom) || rank[b.severity] - rank[a.severity])
      .slice(0, 3);
    if (!show.length) return;
    setToasts((t) => [...show.map((a) => ({ ...a, toastId: `t-${a.id}` })), ...t].slice(0, 3));
  }, []);

  const ingest = useCallback((raised, { toast = true } = {}) => {
    if (!raised.length) return;
    setAlerts((prev) => [...raised.slice().reverse(), ...prev].slice(0, 400));
    setUnread((u) => u + raised.length);
    if (toast) {
      pushToasts(raised);
      const { prefs, watchlist: wl } = notifyRef.current;
      if (prefs.enabled) notifyAlerts(filterForNotify(raised, prefs, wl), prefs);
    }
  }, [pushToasts]);

  // Seed the alert feed from the last two weeks of history (no toasts).
  useEffect(() => {
    const now = Date.now();
    const seeded = [];
    for (let i = N - 14; i < N; i += 1) {
      const t = now - (N - 1 - i) * DATA_CONFIG.refreshMs;
      seeded.push(...engine.evaluate(sim, i, t));
    }
    seeded.push(...engine.evaluateCustom(sim, N - 1, rulesRef.current, now));
    ingest(seeded, { toast: false });
    setUnread(Math.min(seeded.length, 9));
    service.init().then(() => setVersion((v) => v + 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep links from notification taps: #country-PAK or #alerts, plus messages from the service worker.
  useEffect(() => {
    const open = ({ iso3, tab: t }) => {
      if (iso3 && sim.countries[iso3]) {
        setTab('overview');
        setSelection({ type: 'country', id: iso3 });
        setFlyTo({ type: 'country', id: iso3, nonce: Date.now() });
      } else if (t) setTab(t);
    };
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (!h) return;
      if (h.startsWith('country-')) open({ iso3: h.slice(8).toUpperCase() });
      else if (h === 'alerts') open({ tab: 'alerts' });
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* ignore */ }
    };
    fromHash();
    const onMsg = (e) => { if (e.data?.type === 'open') open(e.data); };
    const onLocal = (e) => open({ iso3: e.detail });
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('gmp:open-country', onLocal);
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('gmp:open-country', onLocal);
      navigator.serviceWorker?.removeEventListener('message', onMsg);
    };
  }, [sim]);

  const doRefresh = useCallback(async () => {
    await service.refresh();
    const now = Date.now();
    const raised = [
      ...engine.evaluate(sim, sim.length - 1, now),
      ...engine.evaluateCustom(sim, sim.length - 1, rulesRef.current, now),
    ];
    ingest(raised);
    setLastUpdated(now);
    setVersion((v) => v + 1);
  }, [engine, ingest, service, sim]);

  // Auto-refresh loop.
  useEffect(() => {
    if (livePaused) return undefined;
    setNextRefreshAt(Date.now() + refreshMs);
    const id = setInterval(() => {
      doRefresh();
      setNextRefreshAt(Date.now() + refreshMs);
    }, refreshMs);
    return () => clearInterval(id);
  }, [refreshMs, livePaused, doRefresh]);

  // Time-slider replay.
  useEffect(() => {
    if (!playing) return undefined;
    const step = Math.max(1, Math.round(range.days / 90));
    const id = setInterval(() => {
      setCursor((c) => {
        const cur = c == null ? 0 : c;
        const next = cur + step;
        if (next >= range.days - 1) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 70);
    return () => clearInterval(id);
  }, [playing, range.days]);


  const select = useCallback((sel, { fly = true } = {}) => {
    setSelection(sel);
    if (sel && fly) setFlyTo({ ...sel, nonce: Date.now() });
  }, []);

  const toggleWatch = useCallback((kind, id) => {
    setWatchlist((w) => {
      const list = w[kind];
      return { ...w, [kind]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
    });
  }, []);

  const addRule = useCallback((rule) => {
    const r = { ...rule, id: `r${Date.now().toString(36)}${(ruleSeq += 1)}`, enabled: true };
    setRules((rs) => [r, ...rs]);
    // Evaluate immediately so a rule that is already true fires right away.
    const raised = engine.evaluateCustom(sim, sim.length - 1, [r], Date.now());
    ingest(raised);
    return r;
  }, [engine, ingest, sim]);
  const removeRule = useCallback((id) => setRules((rs) => rs.filter((r) => r.id !== id)), []);
  const toggleRule = useCallback((id) => setRules((rs) => rs.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))), []);

  const injectShock = useCallback((type, iso3) => {
    sim.injectShock(type, iso3);
    doRefresh();
  }, [doRefresh, sim]);

  const setRange = useCallback((id) => {
    setRangeId(id);
    setCursor(null);
    setPlaying(false);
  }, []);

  const activeAlerts = useMemo(() => engine.activeAlerts(), [engine, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = {
    sim, service, engine, version,
    metric, setMetric, sector, setSector, region, setRegion,
    rangeId, range, setRange, cursor, setCursor, playing, setPlaying,
    N, windowStart, cursorIdx, isLive,
    theme, setTheme, palette, setPalette, chart: chartTheme(theme),
    selection, select, flyTo,
    watchlist, toggleWatch,
    rules, addRule, removeRule, toggleRule,
    alerts, activeAlerts, clearAlerts: () => setAlerts([]),
    toasts, dismissToast: (id) => setToasts((t) => t.filter((x) => x.toastId !== id)),
    unread, markRead: () => setUnread(0),
    refreshMs, setRefreshMs, nextRefreshAt, livePaused, setLivePaused, refreshNow: doRefresh, lastUpdated,
    injectShock,
    tab, setTab,
    notifyPrefs, setNotifyPrefs,
  };

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket must be used inside MarketProvider');
  return ctx;
}
