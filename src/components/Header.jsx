import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Activity, Bell, Moon, Sun, Star, SlidersHorizontal, RefreshCw, Pause, Play, X, Undo2, Sparkles, UserRound, Compass } from 'lucide-react';
import GlobalSearch from './GlobalSearch';
import { Link } from '../site/router';
import { HelpMenu } from '../onboarding/Onboarding';
import { startTour } from '../onboarding/state';
import { EMPTY } from '../onboarding/content';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { SECTOR_BY_ID } from '../data/sectors';
import { Delta } from './ui';
import { aggregate, isoListFor, pctChange } from '../engine/metrics';
import { useFilters } from './FilterBar';

const AccountDialog = lazy(() => import('./AccountDialog'));

/** Account button: a person icon, or the signed-in person's initial with a sync dot. */
function AccountButton() {
  const { account } = useMarket();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('gmp:open-account', onOpen);
    return () => window.removeEventListener('gmp:open-account', onOpen);
  }, []);
  const name = account.username;
  const dot = { saved: 'bg-up', syncing: 'bg-accent', offline: 'bg-warn', error: 'bg-down' }[account.status];
  return (
    <>
      <button type="button" data-tour="account" className="icon-btn relative" onClick={() => setOpen(true)} title={name ? `Account: ${name}` : 'Sign in to use your watchlist and alerts on every device'} aria-label={name ? `Account, signed in as ${name}` : 'Sign in or create an account'}>
        {name ? <span className="text-sm font-bold uppercase text-accent">{name.slice(0, 1)}</span> : <UserRound size={15} />}
        {name && dot && <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-panel ${dot}`} aria-hidden="true" />}
      </button>
      {open && <Suspense fallback={null}><AccountDialog onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}

function LiveIndicator() {
  const { nextRefreshAt, livePaused, setLivePaused, refreshNow, refreshMs, setRefreshMs, lastUpdated, syncStatus, resync } = useMarket();
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const secs = Math.max(0, Math.ceil((nextRefreshAt - Date.now()) / 1000));
  const synced = syncStatus === 'synced';
  const scenario = syncStatus === 'scenario';
  const label = livePaused ? 'PAUSED' : syncStatus === 'connecting' ? 'SYNCING' : scenario ? 'SCENARIO' : 'LIVE';
  const tone = livePaused || syncStatus === 'connecting' ? 'text-faint' : scenario ? 'text-warn' : 'text-up';
  const tip = synced
    ? 'Live market shared with the alert server. A new trading session every minute.'
    : scenario
      ? 'You changed this market with the Shock lab. Alerts from it stay on this device.'
      : 'Simulated locally in this browser. Each refresh advances one trading session.';
  return (
    <div className="flex items-center gap-1.5">
      <div
        className="flex h-8 items-center gap-2 rounded-lg border border-line bg-raised px-2.5 max-sm:w-8 max-sm:justify-center max-sm:px-0"
        title={`${tip} Last update ${new Date(lastUpdated).toLocaleTimeString()}.`}
      >
        <span className={`live-dot ${livePaused || syncStatus === 'connecting' ? 'paused' : ''}`} style={scenario ? { background: 'rgb(var(--warn))' } : undefined} />
        <span className={`hidden text-xs font-bold tracking-widest sm:inline ${tone}`}>{label}</span>
        <span className="sr-only sm:hidden">{label}</span>
        {!livePaused && syncStatus !== 'connecting' && <span className="num hidden text-xs text-muted md:inline">{secs}s</span>}
      </div>
      {scenario && (
        <button type="button" className="btn h-8 border-warn/50 px-2 text-xs" onClick={resync} title="Discard your scenario and return to the shared live market">
          <Undo2 size={13} /> <span className="hidden sm:inline">Back to live</span>
        </button>
      )}
      {!synced && !scenario && syncStatus !== 'connecting' && (
      <select
        className="hidden h-8 rounded-lg border border-line bg-raised px-1.5 text-xs text-muted lg:block"
        value={refreshMs}
        onChange={(e) => setRefreshMs(Number(e.target.value))}
        aria-label="Refresh interval"
        title="Refresh interval"
      >
        <option value={60000}>Every 60s</option>
        <option value={15000}>Every 15s</option>
        <option value={5000}>Demo · 5s</option>
      </select>
      )}
      <button type="button" className="icon-btn hidden sm:inline-flex" onClick={() => setLivePaused((p) => !p)} title={livePaused ? 'Resume live updates' : 'Pause live updates'} aria-label="Toggle live updates">
        {livePaused ? <Play size={14} /> : <Pause size={14} />}
      </button>
      <button type="button" className="icon-btn hidden sm:inline-flex" onClick={refreshNow} title="Refresh now" aria-label="Refresh now">
        <RefreshCw size={14} />
      </button>
    </div>
  );
}

function WatchlistMenu({ onClose }) {
  const { watchlist, toggleWatch, sim, N, select, setSector, setMetric, setTab } = useMarket();
  return (
    <div className="absolute right-0 z-[1300] mt-2 w-80 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl animate-fadeUp">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="card-title flex items-center gap-2"><Star size={14} className="text-warn" /> Watchlist</span>
        <button type="button" onClick={onClose} className="text-muted hover:text-fg" aria-label="Close"><X size={15} /></button>
      </div>
      <div className="max-h-96 overflow-y-auto p-2 scroll-thin">
        <div className="label px-2 pt-1">Countries</div>
        {watchlist.countries.length === 0 && <p className="px-2 pb-2 text-xs text-muted">{EMPTY.watchlistCountries}</p>}
        {watchlist.countries.map((iso) => {
          const c = sim.countries[iso];
          const meta = COUNTRY_BY_ISO3[iso];
          return (
            <div key={iso} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-raised">
              <button type="button" className="flex flex-1 items-center gap-2 text-left" onClick={() => { setTab('overview'); select({ type: 'country', id: iso }); onClose(); }}>
                <span>{flagEmoji(meta.iso2)}</span>
                <span className="text-sm text-fg">{meta.name}</span>
                <span className="ml-auto text-xs text-muted">{meta.stockIndex}</span>
                <Delta value={pctChange(c.hist.stock, N - 1, 1)} digits={2} />
              </button>
              <button type="button" onClick={() => toggleWatch('countries', iso)} className="text-faint opacity-0 hover:text-down group-hover:opacity-100" aria-label={`Remove ${meta.name}`}><X size={13} /></button>
            </div>
          );
        })}
        <div className="label px-2 pt-3">Sectors</div>
        {watchlist.sectors.length === 0 && <p className="px-2 pb-2 text-xs text-muted">Star sectors in the sector tracker.</p>}
        {watchlist.sectors.map((sid) => {
          const all = isoListFor('all');
          const now = aggregate(sim, all, (iso) => sim.countries[iso].sectorHist[sid][N - 1]);
          const wk = aggregate(sim, all, (iso) => sim.countries[iso].sectorHist[sid][N - 8]);
          return (
            <div key={sid} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-raised">
              <button type="button" className="flex flex-1 items-center gap-2 text-left" onClick={() => { setSector(sid); setMetric('demand'); setTab('overview'); onClose(); }}>
                <span className="text-sm text-fg">{SECTOR_BY_ID[sid].name}</span>
                <span className="num ml-auto text-xs text-muted">{now.toFixed(1)}% growth</span>
                <Delta value={now - wk} unit="pp" digits={2} />
              </button>
              <button type="button" onClick={() => toggleWatch('sectors', sid)} className="text-faint opacity-0 hover:text-down group-hover:opacity-100" aria-label="Remove sector"><X size={13} /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Header({ onToggleFilters }) {
  const { active: activeFilters } = useFilters();
  const { theme, setTheme, unread, markRead, setTab, watchlist, assistantOpen, setAssistantOpen } = useMarket();
  const [watchOpen, setWatchOpen] = useState(false);
  const wref = useRef(null);
  useEffect(() => {
    if (!watchOpen) return undefined;
    const close = (e) => { if (!wref.current?.contains(e.target)) setWatchOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [watchOpen]);

  return (
    <header className="sticky top-[env(safe-area-inset-top,0px)] z-[1100] border-b border-line bg-page/85 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button type="button" className="icon-btn relative lg:w-auto lg:gap-1.5 lg:px-3 lg:text-sm lg:font-semibold" onClick={onToggleFilters} aria-label={activeFilters ? `Open filters (${activeFilters} on)` : 'Open filters'} title="Filters: map metric, region, time range and more">
          <SlidersHorizontal size={15} /><span className="hidden lg:inline">Filters</span>
          {activeFilters > 0 && <span className="num absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-page lg:static lg:ml-0.5" aria-hidden="true">{activeFilters}</span>}
        </button>
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg" aria-label="Global Market Pulse, home page">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent/30 to-accent/5 ring-1 ring-accent/40">
            <Activity size={17} className="text-accent" />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-sm font-bold tracking-tight text-fg">Global Market Pulse</span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-faint">Market intelligence</span>
          </span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-center px-1">
          <GlobalSearch />
        </div>
        <div className="flex items-center gap-1.5">
          <LiveIndicator />
          <button
            type="button"
            data-tour="ask"
            className={`icon-btn ${assistantOpen ? 'border-accent/60 text-accent' : ''}`}
            onClick={() => setAssistantOpen((o) => !o)}
            title="Ask the AI assistant"
            aria-label="Ask the AI assistant"
          >
            <Sparkles size={15} />
          </button>
          <button
            type="button"
            data-tour="alerts"
            className="icon-btn relative"
            onClick={() => { setTab('alerts'); markRead(); }}
            title="Alerts"
            aria-label={`Alerts, ${unread} unread`}
          >
            <Bell size={15} />
            {unread > 0 && (
              <span className="num absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-down px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>
            )}
          </button>
          <div className="relative" ref={wref}>
            <button type="button" data-tour="watchlist" className="icon-btn" onClick={() => setWatchOpen((o) => !o)} title="Watchlist" aria-label="Watchlist">
              <Star size={15} className={watchlist.countries.length + watchlist.sectors.length ? 'fill-warn text-warn' : ''} />
            </button>
            {watchOpen && <WatchlistMenu onClose={() => setWatchOpen(false)} />}
          </div>
          <button type="button" className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 text-xs font-semibold text-fg hover:border-accent hover:text-accent max-sm:w-8 max-sm:justify-center max-sm:px-0" onClick={() => { setTab('overview'); startTour(); }} title="Take a quick tour of the dashboard" aria-label="Take the tour">
            <Compass size={14} aria-hidden="true" /><span className="hidden sm:inline">Take the tour</span>
          </button>
          <span className="hidden sm:block"><HelpMenu /></span>
          <button type="button" className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Toggle theme" aria-label="Toggle dark mode">
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <AccountButton />
        </div>
      </div>
    </header>
  );
}
