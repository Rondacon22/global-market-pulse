import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createDataService } from '../services/dataService';
import { AlertEngine } from '../engine/alertEngine';
import { RANGES } from '../engine/metrics';
import { DATA_CONFIG } from '../services/config';
import { load, save } from '../utils/storage';
import { chartTheme } from '../utils/colors';
import { DEFAULT_NOTIFY_PREFS, filterForNotify, notifyAlerts, syncPushSubscription } from '../services/notifications';
import { TICK_MS, tickStartMs } from '../engine/simulator';
import { WEATHER_SCENARIOS } from '../data/weather';
import { DEFAULT_SAVED_ROUTES, ROUTE_SCENARIOS } from '../data/logistics';
import { useAccount } from '../services/account';

const MarketContext = createContext(null);

const DEFAULT_WATCHLIST = { countries: ['USA', 'PAK', 'IND'], sectors: ['technology'] };
const DEFAULT_RULES = [
  { id: 'r-default-1', name: "Pakistan's retail sector falls below 2% growth", iso3: 'PAK', metric: 'sector:retail', op: 'below', threshold: 2, severity: 'warning', enabled: true },
];

let ruleSeq = 0;

// Starter examples every new visitor has; not copied into an existing account on sign-in.
const STARTER = {
  countries: DEFAULT_WATCHLIST.countries,
  sectors: DEFAULT_WATCHLIST.sectors,
  rules: DEFAULT_RULES.map((r) => r.id),
  routes: DEFAULT_SAVED_ROUTES.map((r) => r.id),
};

const TOAST_GAP = 3 * 60e3; // routine pop-ups: at most one every 3 minutes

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
  // Which map the Live map tab shows: 'main', 'weather' or 'split' (side by side, wide screens only).
  const [mapView, setMapView] = useState(() => load('mapView', 'main'));
  const [avoidOn, setAvoidOn] = useState(() => load('avoidOn', false));
  const [weatherType, setWeatherType] = useState('all'); // filter: weather event type
  const [transportMode, setTransportMode] = useState('all'); // filter: transport mode
  const [riskLevel, setRiskLevel] = useState('watch'); // filter: minimum route risk level
  const [savedRoutes, setSavedRoutes] = useState(() => load('savedRoutes', DEFAULT_SAVED_ROUTES));
  const [plannerQuery, setPlannerQuery] = useState(() => load('plannerQuery', { from: 'khi', to: 'dxb', mode: 'sea' }));
  const savedRoutesRef = useRef(savedRoutes);
  savedRoutesRef.current = savedRoutes;
  const [selection, setSelection] = useState(null);
  const [watchlist, setWatchlist] = useState(() => load('watchlist', DEFAULT_WATCHLIST));
  const [rules, setRules] = useState(() => load('rules', DEFAULT_RULES));
  const [notifyPrefs, setNotifyPrefs] = useState(() => ({ ...DEFAULT_NOTIFY_PREFS, ...load('notifyPrefs', {}) }));
  const notifyRef = useRef({ prefs: notifyPrefs, watchlist: null });
  const [alerts, setAlerts] = useState([]); // history log, newest first
  const [toasts, setToasts] = useState([]);
  // On-screen pop-ups: 'important' (default) | 'all' | 'off'. Kept per device.
  const [popups, setPopups] = useState(() => load('popups', 'important'));
  const popupsRef = useRef(popups);
  popupsRef.current = popups;
  const lastToastAt = useRef(0);
  const [unread, setUnread] = useState(0);
  const [refreshMs, setRefreshMs] = useState(DATA_CONFIG.refreshMs);
  const [nextRefreshAt, setNextRefreshAt] = useState(Date.now() + DATA_CONFIG.refreshMs);
  const [livePaused, setLivePaused] = useState(false);
  const [tab, setTab] = useState('overview');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [flyTo, setFlyTo] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(Date.now());
  // 'local' = browser-only simulation · 'connecting' · 'synced' = shared market from the alert server
  // · 'scenario' = synced market changed locally via the Shock lab
  const [syncStatus, setSyncStatus] = useState(service.server ? 'connecting' : 'local');
  // False until the market has been built once (from the alert server, or locally).
  const [ready, setReady] = useState(false);
  const [pushState, setPushState] = useState('off'); // off | connecting | active | error | unavailable
  const syncRef = useRef(syncStatus);
  syncRef.current = syncStatus;
  const pushRef = useRef(pushState);
  pushRef.current = pushState;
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
  useEffect(() => save('mapView', mapView), [mapView]);
  useEffect(() => save('avoidOn', avoidOn), [avoidOn]);
  useEffect(() => save('savedRoutes', savedRoutes), [savedRoutes]);
  useEffect(() => save('plannerQuery', plannerQuery), [plannerQuery]);
  useEffect(() => save('watchlist', watchlist), [watchlist]);
  useEffect(() => save('rules', rules), [rules]);
  useEffect(() => save('notifyPrefs', notifyPrefs), [notifyPrefs]);
  useEffect(() => save('popups', popups), [popups]);
  notifyRef.current = { prefs: notifyPrefs, watchlist };
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  /**
   * One pop-up at a time. Several alerts at once become one summary, and
   * routine alerts wait at least TOAST_GAP since the last pop-up (they still
   * show in the bell and the alert feed).
   */
  const pushToasts = useCallback((list) => {
    const mode = popupsRef.current;
    if (mode === 'off') return;
    const wl = notifyRef.current.watchlist?.countries || [];
    const own = (a) => a.custom || a.routeId;
    const pick = list.filter((a) => (mode === 'all'
      ? own(a) || a.severity !== 'watch'
      : own(a) || a.severity === 'critical' || (a.severity === 'warning' && wl.includes(a.iso3))));
    if (!pick.length) return;
    const now = Date.now();
    if (!pick.some(own) && now - lastToastAt.current < TOAST_GAP) return;
    lastToastAt.current = now;
    const rank = { critical: 3, warning: 2, watch: 1 };
    const sorted = pick.slice().sort((a, b) => Number(own(b)) - Number(own(a)) || rank[b.severity] - rank[a.severity]);
    const top = sorted[0];
    setToasts([sorted.length === 1
      ? { ...top, toastId: `t-${top.id}` }
      : { ...top, toastId: `t-sum-${now}`, summary: sorted.length, places: [...new Set(sorted.map((a) => a.location))] }]);
  }, []);

  const ingest = useCallback((raised, { toast = true } = {}) => {
    if (!raised.length) return;
    setAlerts((prev) => [...raised.slice().reverse(), ...prev].slice(0, 400));
    setUnread((u) => u + raised.length);
    if (toast) {
      pushToasts(raised);
      const { prefs, watchlist: wl } = notifyRef.current;
      if (prefs.enabled && pushRef.current !== 'active') notifyAlerts(filterForNotify(raised, prefs, wl), prefs);
    }
  }, [pushToasts]);

  /** Rebuild the alert feed from the last two weeks of history (no toasts). */
  const seedAlerts = useCallback(() => {
    engine.active.clear();
    engine.customState.clear();
    const n = sim.length;
    const seeded = [];
    for (let i = n - 14; i < n; i += 1) {
      seeded.push(...engine.evaluate(sim, i, tickStartMs(sim.tick - (n - 1 - i))));
    }
    seeded.push(...engine.evaluateCustom(sim, n - 1, rulesRef.current, tickStartMs(sim.tick)));
    engine.routeState.clear();
    engine.evaluateRoutes(sim, Date.now(), savedRoutesRef.current); // records current best paths (no alerts)
    setAlerts([]);
    ingest(seeded, { toast: false });
    setUnread(Math.min(seeded.length, 9));
  }, [engine, ingest, sim]);

  const resync = useCallback(async () => {
    if (!service.server) return false;
    setSyncStatus((s) => (s === 'synced' ? s : 'connecting'));
    try {
      await service.sync();
      seedAlerts();
      setSyncStatus('synced');
      setLastUpdated(Date.now());
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      console.warn('[sync] falling back to local simulation:', e.message);
      setSyncStatus('local');
      return false;
    }
  }, [seedAlerts, service]);

  // If the server was unreachable (or restarting), keep retrying quietly every minute.
  useEffect(() => {
    if (!service.server || syncStatus !== 'local') return undefined;
    const id = setInterval(() => { resync(); }, 60_000);
    return () => clearInterval(id);
  }, [syncStatus, resync, service]);

  useEffect(() => {
    let alive = true;
    service.start().then((status) => {
      if (!alive) return;
      seedAlerts();
      setSyncStatus(status);
      setReady(true);
      setLastUpdated(Date.now());
      setVersion((v) => v + 1);
      service.init().then(() => setVersion((v) => v + 1));
    });
    return () => { alive = false; };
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
      else if (['alerts', 'routes', 'weather', 'sectors', 'demographics', 'compare'].includes(h)) open({ tab: h });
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

  /** Local-only step (no server, or Shock-lab scenario). */
  const localStep = useCallback(async () => {
    await service.refresh();
    const now = Date.now();
    const raised = [
      ...engine.evaluate(sim, sim.length - 1, now),
      ...engine.evaluateCustom(sim, sim.length - 1, rulesRef.current, now),
      ...engine.evaluateRoutes(sim, now, savedRoutesRef.current),
    ];
    ingest(raised);
    setLastUpdated(now);
    setVersion((v) => v + 1);
  }, [engine, ingest, service, sim]);

  /** Synced: advance to the shared clock's current tick, evaluating every tick passed. */
  const catchUp = useCallback(async () => {
    const target = service.targetTick();
    const behind = target - sim.tick;
    if (behind <= 0) return;
    if (behind > 120) { await resync(); return; } // long sleep: reload instead of replaying
    const raised = [];
    sim.advanceTo(target, (s) => {
      const t = tickStartMs(s.tick);
      raised.push(...engine.evaluate(s, s.length - 1, t), ...engine.evaluateCustom(s, s.length - 1, rulesRef.current, t));
    });
    raised.push(...engine.evaluateRoutes(sim, Date.now(), savedRoutesRef.current));
    ingest(raised);
    setLastUpdated(Date.now());
    setVersion((v) => v + 1);
  }, [engine, ingest, resync, service, sim]);

  const doRefresh = useCallback(() => (syncRef.current === 'synced' ? catchUp() : localStep()), [catchUp, localStep]);

  // Auto-refresh loop. Synced: aligned to the shared one-minute clock. Local: user-chosen interval.
  useEffect(() => {
    if (!ready || livePaused || syncStatus === 'connecting') return undefined;
    if (syncStatus === 'synced') {
      let timer;
      const schedule = () => {
        const next = tickStartMs(service.targetTick() + 1) + 1500;
        setNextRefreshAt(next);
        timer = setTimeout(() => { catchUp(); schedule(); }, Math.max(500, next - Date.now()));
      };
      catchUp();
      schedule();
      const onVisible = () => { if (document.visibilityState === 'visible') catchUp(); };
      document.addEventListener('visibilitychange', onVisible);
      return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
    }
    setNextRefreshAt(Date.now() + refreshMs);
    const id = setInterval(() => {
      localStep();
      setNextRefreshAt(Date.now() + refreshMs);
    }, refreshMs);
    return () => clearInterval(id);
  }, [ready, refreshMs, livePaused, syncStatus, catchUp, localStep, service]);

  // Keep the alert server's copy of this device's alert settings up to date (for push while closed).
  useEffect(() => {
    if (!service.server || syncStatus === 'connecting') return undefined;
    const id = setTimeout(async () => {
      if (notifyPrefs.enabled && pushRef.current !== 'active') setPushState('connecting');
      const result = await syncPushSubscription({
        server: service.server,
        vapidPublicKey: service.vapidPublicKey,
        enabled: notifyPrefs.enabled,
        prefs: notifyPrefs,
        watchlist,
        rules,
        routes: savedRoutes,
      });
      setPushState(result);
    }, 1200);
    return () => clearTimeout(id);
  }, [notifyPrefs, watchlist, rules, savedRoutes, syncStatus, service]);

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

  const injectWeather = useCallback((scenarioId) => {
    const sc = WEATHER_SCENARIOS.find((x) => x.id === scenarioId);
    if (!sc) return;
    const ev = sim.injectWeather(sc);
    if (syncRef.current === 'synced') setSyncStatus('scenario');
    setMapView((v) => (v === 'split' ? v : 'weather'));
    localStep();
    setSelection({ type: 'weather', id: ev.id });
    setFlyTo({ type: 'weather', id: ev.id, nonce: Date.now() });
  }, [localStep, sim]);

  const SCENARIO_FOCUS = {
    hormuz: { from: 'khi', to: 'dxb', mode: 'sea' },
    redsea: { from: 'sha', to: 'rtm', mode: 'sea' },
    'khi-strike': { from: 'lhe', to: 'dxb', mode: 'sea' },
    'm2-closure': { from: 'lhe', to: 'isb', mode: 'road' },
    torkham: { from: 'lhe', to: 'torkham', mode: 'road' },
    'jebel-ali': { from: 'khi', to: 'dxb', mode: 'sea' },
  };
  const injectDisruption = useCallback((scenarioId) => {
    if (!ROUTE_SCENARIOS.some((x) => x.id === scenarioId)) return;
    sim.injectDisruption(scenarioId);
    if (syncRef.current === 'synced') setSyncStatus('scenario');
    setAvoidOn(true);
    if (SCENARIO_FOCUS[scenarioId]) setPlannerQuery(SCENARIO_FOCUS[scenarioId]);
    localStep();
    setTab('routes');
  }, [localStep, sim]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRoute = useCallback((q) => {
    setSavedRoutes((rs) => (rs.some((r) => r.from === q.from && r.to === q.to && r.mode === q.mode)
      ? rs
      : [...rs, { id: `sr-${Date.now().toString(36)}`, from: q.from, to: q.to, mode: q.mode }].slice(-10)));
  }, []);
  const removeRoute = useCallback((id) => setSavedRoutes((rs) => rs.filter((r) => r.id !== id)), []);

  /** What tapping an alert opens: route → Routes tab, weather → event card, otherwise the country. */
  const openAlert = useCallback((a) => {
    if (a.routeId) {
      const r = savedRoutesRef.current.find((x) => x.id === a.routeId);
      if (r) setPlannerQuery({ from: r.from, to: r.to, mode: r.mode });
      setTab('routes');
      return;
    }
    if (a.category === 'route') { setAvoidOn(true); setTab('routes'); return; }
    if (a.eventId && sim.weatherLog.some((e) => e.id === a.eventId)) { setTab('overview'); setSelection({ type: 'weather', id: a.eventId }); return; }
    if (sim.countries[a.iso3]) {
      setTab('overview');
      setSelection({ type: 'country', id: a.iso3 });
      setFlyTo({ type: 'country', id: a.iso3, nonce: Date.now() });
    }
  }, [sim]);

  const injectShock = useCallback((type, iso3) => {
    sim.injectShock(type, iso3);
    // A shock only changes this browser's copy, so leave the shared clock until "Back to live".
    if (syncRef.current === 'synced') setSyncStatus('scenario');
    localStep();
  }, [localStep, sim]);

  const setRange = useCallback((id) => {
    setRangeId(id);
    setCursor(null);
    setPlaying(false);
  }, []);

  const activeAlerts = useMemo(() => engine.activeAlerts(), [engine, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Account: watchlist, custom alerts, saved routes and settings follow the person between devices.
  const account = useAccount({
    server: service.server,
    values: { watchlist, rules, savedRoutes, notifyPrefs, theme, palette },
    apply: (d) => {
      if (d.watchlist) setWatchlist(d.watchlist);
      if (d.rules) setRules(d.rules);
      if (d.savedRoutes) setSavedRoutes(d.savedRoutes);
      if (d.notify) setNotifyPrefs((p) => ({ ...p, ...d.notify, enabled: p.enabled }));
      if (d.theme) setTheme(d.theme);
      if (d.palette) setPalette(d.palette);
    },
    starter: STARTER,
  });

  const value = {
    account,
    sim, service, engine, version,
    metric, setMetric, sector, setSector, region, setRegion,
    rangeId, range, setRange, cursor, setCursor, playing, setPlaying,
    N, windowStart, cursorIdx, isLive,
    theme, setTheme, palette, setPalette, chart: chartTheme(theme),
    selection, select, flyTo,
    watchlist, toggleWatch,
    rules, addRule, removeRule, toggleRule,
    alerts, activeAlerts, clearAlerts: () => setAlerts([]),
    popups, setPopups,
    toasts, dismissToast: (id) => setToasts((t) => t.filter((x) => x.toastId !== id)),
    unread, markRead: () => setUnread(0),
    refreshMs, setRefreshMs, nextRefreshAt, livePaused, setLivePaused, refreshNow: doRefresh, lastUpdated,
    injectShock, injectWeather, mapView, setMapView,
    injectDisruption, avoidOn, setAvoidOn, weatherType, setWeatherType, transportMode, setTransportMode, riskLevel, setRiskLevel,
    savedRoutes, saveRoute, removeRoute, plannerQuery, setPlannerQuery, openAlert,
    assistantOpen, setAssistantOpen,
    syncStatus, resync, pushState, tickMs: TICK_MS,
    tab, setTab,
    notifyPrefs, setNotifyPrefs,
  };

  return <MarketContext.Provider value={value}>{ready ? children : <MarketLoading />}</MarketContext.Provider>;
}

/** Shown for the moment it takes to build the market (usually well under a second). */
function MarketLoading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center" role="status" aria-live="polite">
      <span className="live-dot" aria-hidden="true" />
      <p className="text-sm font-semibold text-fg">Loading the live market…</p>
      <p className="max-w-xs text-xs text-muted">Fetching the shared market from the alert server.</p>
    </div>
  );
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket must be used inside MarketProvider');
  return ctx;
}
