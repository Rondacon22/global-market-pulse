import { useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Layers, Users, GitCompare, BellRing, Database, CloudSun, Route as RouteIcon } from 'lucide-react';
import { MarketProvider, useMarket } from './store/MarketContext';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import KpiCards from './components/KpiCards';
import MapView from './components/MapView';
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

function Overview() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2" data-tour="map"><MapView /></div>
        <AlertPanel className="h-[520px] xl:h-auto xl:max-h-[668px]" />
      </div>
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
