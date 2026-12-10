import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Layers, Users, GitCompare, BellRing, Database, CloudSun, Route as RouteIcon, Columns2 } from 'lucide-react';
import { MarketProvider, useMarket } from './store/MarketContext';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import KpiCards from './components/KpiCards';
import MapView from './components/MapView';
import TimeSlider from './components/TimeSlider';
import AlertPanel from './components/AlertPanel';
import Toasts from './components/Toasts';
import { AssistantLauncher } from './assistant/AssistantLauncher';

// Everything off the first screen loads on demand, so phones get the map sooner.
const AlertsCenter = lazy(() => import('./components/AlertsCenter'));
const SectorDashboard = lazy(() => import('./components/SectorDashboard'));
const SectorTracker = lazy(() => import('./components/SectorTracker').then((m) => ({ default: m.SectorTracker })));
const TrendingNow = lazy(() => import('./components/SectorTracker').then((m) => ({ default: m.TrendingNow })));
const DemographicsPanel = lazy(() => import('./components/DemographicsPanel'));
const ComparisonTool = lazy(() => import('./components/ComparisonTool'));
const DetailPanel = lazy(() => import('./components/DetailPanel'));
const WeatherPanel = lazy(() => import('./components/WeatherPanel'));
const RoutePlanner = lazy(() => import('./components/RoutePlanner'));
const AssistantPanel = lazy(() => import('./assistant/AssistantPanel'));
const WeatherEventPanel = lazy(() => import('./components/WeatherEvent').then((m) => ({ default: m.WeatherEventPanel })));

const PanelLoading = () => <div className="card h-72 animate-pulse" aria-busy="true" aria-label="Loading" />;

/** True from the first time `cond` is true (so a panel loads when first needed, then stays). */
function useOnceTrue(cond) {
  const [on, setOn] = useState(cond);
  useEffect(() => { if (cond) setOn(true); }, [cond]);
  return on || cond;
}
import { Link, navigate, usePath } from './site/router';
import { TAB_BY_ID, TAB_BY_PATH } from './site/meta';
import Onboarding from './onboarding/Onboarding';
import Checklist from './onboarding/Checklist';

// The Weather map (and its weather calculations) downloads only when someone opens it.
const WeatherMap = lazy(() => import('./components/WeatherMap'));

const TABS = [
  { id: 'overview', label: 'Live map', icon: MapIcon },
  { id: 'weather', label: 'Weather', icon: CloudSun },
  { id: 'routes', label: 'Routes', icon: RouteIcon },
  { id: 'sectors', label: 'Sectors & trends', icon: Layers },
  { id: 'demographics', label: 'Demographics', icon: Users },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'alerts', label: 'Alerts', icon: BellRing },
];

function Tabs() {
  const { tab, setTab, activeAlerts, markRead } = useMarket();
  return (
    <nav data-tour="tabs" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 scroll-thin" aria-label="Sections">
      {TABS.map((t) => {
        const on = tab === t.id;
        return (
          <Link
            key={t.id}
            to={TAB_BY_ID[t.id].path}
            onClick={() => { setTab(t.id); if (t.id === 'alerts') markRead(); }}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${on ? 'bg-panel text-fg shadow-[inset_0_0_0_1px_rgb(var(--line)),inset_0_-2px_0_rgb(var(--accent))]' : 'text-muted hover:bg-panel/60 hover:text-fg'}`}
            aria-current={on ? 'page' : undefined}
          >
            <t.icon size={15} className={on ? 'text-accent' : ''} />
            {t.label}
            {t.id === 'alerts' && activeAlerts.length > 0 && (
              <span className="num rounded-full bg-down/15 px-1.5 text-[11px] font-bold text-down">{activeAlerts.length}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function useMedia(query) {
  const get = () => { try { return window.matchMedia(query).matches; } catch { return false; } };
  const [on, setOn] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setOn(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return on;
}

const MAP_TABS = [
  { id: 'main', label: 'Main map', hint: 'Markets & logistics', icon: MapIcon },
  { id: 'weather', label: 'Weather map', hint: 'Temperature, rain, wind, storms', icon: CloudSun },
];

function MapLoading() {
  return (
    <div className="card flex h-[440px] items-center justify-center text-sm text-muted sm:h-[540px] xl:h-[600px]" role="status">
      <CloudSun size={18} className="mr-2 animate-pulse text-accent" aria-hidden="true" /> Loading the weather map…
    </div>
  );
}

/** "Main map | Weather map" switch, with side by side on wide screens. Pan and zoom are shared. */
function MapArea() {
  const { mapView, setMapView, flyTo } = useMarket();
  const wide = useMedia('(min-width: 1280px)');
  const view = mapView === 'split' && !wide ? 'main' : mapView;
  const split = view === 'split';
  // Opening a weather event from elsewhere shows it on the Weather map.
  useEffect(() => {
    if (flyTo?.type === 'weather' && Date.now() - flyTo.nonce < 5000 && view === 'main') setMapView('weather');
  }, [flyTo]); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = view === 'weather' ? 'main' : 'weather';
    setMapView(next);
    document.getElementById(`maptab-${next}`)?.focus();
  };
  return (
    <section aria-label="Maps" className="space-y-3" data-tour="map">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Choose a map" onKeyDown={onKey} className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-raised p-1 sm:inline-grid sm:w-auto">
          {MAP_TABS.map((t) => {
            const on = view === t.id;
            const shown = on || split;
            return (
              <button
                key={t.id}
                id={`maptab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={on || (split && t.id === 'main') ? 0 : -1}
                onClick={() => setMapView(t.id)}
                title={t.hint}
                className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${shown ? 'bg-panel text-fg shadow-[inset_0_0_0_1px_rgb(var(--line))]' : 'text-muted hover:text-fg'} ${on ? 'shadow-[inset_0_0_0_1px_rgb(var(--line)),inset_0_-2px_0_rgb(var(--accent))]' : ''}`}
              >
                <t.icon size={15} className={shown ? 'text-accent' : ''} aria-hidden="true" />{t.label}
              </button>
            );
          })}
        </div>
        {wide && (
          <button
            type="button"
            aria-pressed={split}
            onClick={() => setMapView(split ? 'main' : 'split')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${split ? 'border-accent/60 bg-accent/15 text-fg' : 'border-line bg-raised text-muted hover:text-fg'}`}
          >
            <Columns2 size={15} className={split ? 'text-accent' : ''} aria-hidden="true" /> Side by side
          </button>
        )}
      </div>
      <div className={split ? 'grid grid-cols-2 gap-4' : ''}>
        {(view === 'main' || split) && <MapView compact={split} />}
        {(view === 'weather' || split) && (
          <Suspense fallback={<MapLoading />}><WeatherMap compact={split} /></Suspense>
        )}
      </div>
      <div className="card overflow-hidden [&>div]:border-t-0"><TimeSlider /></div>
    </section>
  );
}

function Overview() {
  const { mapView } = useMarket();
  const wideSplit = useMedia('(min-width: 1280px)') && mapView === 'split';
  return (
    <div className="space-y-4">
      {wideSplit ? (
        <>
          <MapArea />
          <AlertPanel className="h-[520px] xl:h-[460px]" />
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2"><MapArea /></div>
          <AlertPanel className="h-[520px] xl:h-auto xl:max-h-[760px]" />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Suspense fallback={<div className="xl:col-span-5"><PanelLoading /></div>}>
          <div className="xl:col-span-3"><SectorTracker /></div>
          <div className="xl:col-span-2"><TrendingNow limit={8} /></div>
        </Suspense>
      </div>
    </div>
  );
}

/** Keeps the dashboard tab and the URL (/app, /app/weather, …) in step, both ways. */
function useTabUrl() {
  const { tab, setTab } = useMarket();
  const path = usePath();
  const pathTab = TAB_BY_PATH[path]?.id || 'overview';
  const shown = useRef(tab);
  useEffect(() => {
    if (tab === shown.current) return;
    shown.current = tab;
    if (pathTab !== tab) navigate(`${TAB_BY_ID[tab].path}${window.location.hash}`, { scroll: false });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (pathTab === shown.current) return;
    shown.current = pathTab;
    setTab(pathTab);
  }, [pathTab]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Crumbs() {
  const { tab } = useMarket();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <ol className="flex items-center gap-1.5">
          <li><Link to="/" className="hover:text-fg hover:underline">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link to="/app" className="hover:text-fg hover:underline">Dashboard</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-semibold text-fg">{TAB_BY_ID[tab].label}</li>
        </ol>
      </nav>
      <h1 className="sr-only">Global Market Pulse dashboard: {TAB_BY_ID[tab].label}</h1>
    </div>
  );
}

function Shell() {
  const { tab, selection, assistantOpen } = useMarket();
  const needDetail = useOnceTrue(selection?.type === 'country' || selection?.type === 'city');
  const needWeatherEvent = useOnceTrue(selection?.type === 'weather');
  const needAssistant = useOnceTrue(assistantOpen);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useTabUrl();
  useEffect(() => {
    // The dashboard keeps its own dark/light theme; the site's light-only styles step aside.
    document.documentElement.classList.remove('site');
  }, []);
  return (
    <div id="top" className="min-h-full">
      <a href="#main" className="sr-only z-[3000] rounded-lg bg-accent px-4 py-3 font-semibold text-page focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <Header onToggleFilters={() => setFiltersOpen(true)} />
      <div className="flex">
        <FilterBar open={filtersOpen} onClose={() => setFiltersOpen(false)} />
        <main id="main" tabIndex={-1} className="min-w-0 focus:outline-none flex-1 space-y-4 px-3 py-4 sm:px-5">
          <Crumbs />
          <Checklist />
          <KpiCards />
          <Tabs />
          <div key={tab} className="animate-fadeUp">
            <Suspense fallback={<PanelLoading />}>
              {tab === 'overview' && <Overview />}
              {tab === 'weather' && <WeatherPanel />}
              {tab === 'routes' && <RoutePlanner />}
              {tab === 'sectors' && <SectorDashboard />}
              {tab === 'demographics' && <DemographicsPanel />}
              {tab === 'compare' && <ComparisonTool />}
              {tab === 'alerts' && <AlertsCenter />}
            </Suspense>
          </div>
          <footer className="flex flex-col gap-1 border-t border-line pt-4 text-[11px] text-faint sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-1.5">
              <Database size={12} />
              Data: <b className="text-muted">country figures from the World Bank and IMF · weather from Open-Meteo · market moves simulated</b>
              · each refresh = one trading session
            </span>
            <span>Not investment advice</span>
          </footer>
        </main>
      </div>
      <Suspense fallback={null}>
        {needDetail && <DetailPanel />}
        {needWeatherEvent && <WeatherEventPanel />}
        {needAssistant && <AssistantPanel />}
      </Suspense>
      <AssistantLauncher />
      <Toasts />
      <Onboarding />
    </div>
  );
}

export default function App() {
  return (
    <MarketProvider>
      <Shell />
    </MarketProvider>
  );
}
