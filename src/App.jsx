import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Layers, Users, GitCompare, BellRing, Database, CloudSun, Route as RouteIcon, Columns2 } from 'lucide-react';
import { MarketProvider, useMarket } from './store/MarketContext';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import KpiCards from './components/KpiCards';
import MapView from './components/MapView';
import TimeSlider from './components/TimeSlider';
import AlertPanel from './components/AlertPanel';
import AlertsCenter from './components/AlertsCenter';
import SectorDashboard, { SectorTracker, TrendingNow } from './components/SectorDashboard';
import DemographicsPanel from './components/DemographicsPanel';
import ComparisonTool from './components/ComparisonTool';
import DetailPanel from './components/DetailPanel';
import Toasts from './components/Toasts';
import WeatherPanel from './components/WeatherPanel';
import RoutePlanner from './components/RoutePlanner';
import AssistantPanel, { AssistantLauncher } from './assistant/AssistantPanel';
import { WeatherEventPanel } from './components/WeatherEvent';
import { DATA_CONFIG } from './services/config';
import { Link, navigate, usePath } from './site/router';
import { TAB_BY_ID, TAB_BY_PATH } from './site/meta';
import { WhatsAppFloat } from './whatsapp/WhatsApp';
import Onboarding from './onboarding/Onboarding';
import Checklist from './onboarding/Checklist';
import { setWhatsAppContext } from './whatsapp/whatsapp';
import { COUNTRY_BY_ISO3 } from './data/countries';
import { CITY_BY_ID } from './data/cities';
import { NODE_BY_ID, MODE_BY_ID } from './data/logistics';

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
        <div className="xl:col-span-3"><SectorTracker /></div>
        <div className="xl:col-span-2"><TrendingNow limit={8} /></div>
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

/** Pre-fills WhatsApp messages with what the user is looking at in the dashboard. */
function useWhatsAppContext() {
  const { tab, selection, plannerQuery } = useMarket();
  useEffect(() => {
    let msg;
    if (selection?.type === 'country' && COUNTRY_BY_ISO3[selection.id]) msg = `Hi, I have a question about ${COUNTRY_BY_ISO3[selection.id].name} on the Global Market Pulse live map.`;
    else if (selection?.type === 'city' && CITY_BY_ID[selection.id]) msg = `Hi, I have a question about ${CITY_BY_ID[selection.id].name} on the Global Market Pulse live map.`;
    else if (tab === 'routes' && plannerQuery && NODE_BY_ID[plannerQuery.from] && NODE_BY_ID[plannerQuery.to]) {
      msg = `Hi, I need help with the route ${NODE_BY_ID[plannerQuery.from].name} → ${NODE_BY_ID[plannerQuery.to].name} (${MODE_BY_ID[plannerQuery.mode]?.label || plannerQuery.mode}) in Global Market Pulse.`;
    } else msg = `Hi, I need help with the ${TAB_BY_ID[tab].label} section of the Global Market Pulse dashboard.`;
    setWhatsAppContext(msg);
  }, [tab, selection, plannerQuery]);
  useEffect(() => () => setWhatsAppContext(null), []);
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
  const { tab } = useMarket();
  const [filtersOpen, setFiltersOpen] = useState(false);
  useTabUrl();
  useWhatsAppContext();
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
            {tab === 'overview' && <Overview />}
            {tab === 'weather' && <WeatherPanel />}
            {tab === 'routes' && <RoutePlanner />}
            {tab === 'sectors' && <SectorDashboard />}
            {tab === 'demographics' && <DemographicsPanel />}
            {tab === 'compare' && <ComparisonTool />}
            {tab === 'alerts' && <AlertsCenter />}
          </div>
          <footer className="flex flex-col gap-1 border-t border-line pt-4 text-[11px] text-faint sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-1.5">
              <Database size={12} />
              Data source: <b className="text-muted">{DATA_CONFIG.source === 'hybrid' ? 'World Bank + IMF reference data, simulated markets' : 'Simulated (realistic synthetic data)'}</b>
              · each refresh = one trading session
            </span>
            <span>Adapters ready for World Bank, IMF, Alpha Vantage, Finnhub, News API, OpenWeatherMap, Tomorrow.io, NOAA, Google Maps, Mapbox, MarineTraffic &amp; FlightAware · not investment advice</span>
          </footer>
        </main>
      </div>
      <DetailPanel />
      <WeatherEventPanel />
      <AssistantLauncher />
      <AssistantPanel />
      <Toasts />
      <WhatsAppFloat source={`app:${tab}`} />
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
