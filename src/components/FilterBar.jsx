import { useEffect, useRef, useState } from 'react';
import { TrendingUp, ShoppingBag, LineChart, Flame, Gauge, Globe2, X, Zap, Eye, Smartphone, ChevronRight, CloudLightning, Truck, RotateCcw, Undo2 } from 'lucide-react';
import { notifyStatus } from './PhoneAlerts';
import { useMarket } from '../store/MarketContext';
import { METRIC_LIST, RANGES } from '../engine/metrics';
import { REGIONS, COUNTRIES } from '../data/countries';
import { SECTORS } from '../data/sectors';
import { SHOCK_TYPES } from '../engine/simulator';
import { WEATHER_SCENARIOS, WEATHER_TYPE_LIST } from '../data/weather';
import { ROUTE_SCENARIOS, MODES } from '../data/logistics';
import { Segmented } from './ui';

/** Starting values for every filter (map colours are a display preference, not a filter). */
const FILTER_DEFAULTS = { metric: 'growth', rangeId: '30d', region: 'all', sector: 'all', weatherType: 'all', transportMode: 'all', riskLevel: 'watch' };

/** How many filters differ from the defaults, plus reset and undo. */
export function useFilters() {
  const m = useMarket();
  const current = { metric: m.metric, rangeId: m.rangeId, region: m.region, sector: m.sector, weatherType: m.weatherType, transportMode: m.transportMode, riskLevel: m.riskLevel };
  const active = Object.keys(FILTER_DEFAULTS).filter((k) => current[k] !== FILTER_DEFAULTS[k]).length;
  const apply = (v) => {
    m.setMetric(v.metric); m.setRange(v.rangeId); m.setRegion(v.region); m.setSector(v.sector);
    m.setWeatherType(v.weatherType); m.setTransportMode(v.transportMode); m.setRiskLevel(v.riskLevel);
  };
  return { active, current, reset: () => apply(FILTER_DEFAULTS), restore: apply };
}

function ResetFilters() {
  const { active, current, reset, restore } = useFilters();
  const [undo, setUndo] = useState(null); // filters as they were before the last reset
  useEffect(() => {
    if (!undo) return undefined;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);
  // Changing a filter by hand after a reset drops the undo offer.
  useEffect(() => { if (undo && active > 0) setUndo(null); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  if (undo) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-line bg-accent/10 px-4 py-2 text-xs text-fg" role="status">
        <span>Filters reset.</span>
        <button type="button" className="btn h-8 text-xs" onClick={() => { restore(undo); setUndo(null); }}>
          <Undo2 size={13} aria-hidden="true" /> Undo
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs text-muted">
      <span>{active ? `${active} filter${active > 1 ? 's' : ''} on` : 'No filters on: showing everything'}</span>
      <button type="button" className="btn h-8 text-xs" disabled={!active} onClick={() => { setUndo(current); reset(); }}>
        <RotateCcw size={13} aria-hidden="true" /> Reset all
      </button>
    </div>
  );
}

const METRIC_ICONS = { growth: TrendingUp, spending: ShoppingBag, stock: LineChart, inflation: Flame, demand: Gauge };

function Section({ title, children }) {
  return (
    <div className="border-b border-line/70 px-4 py-4 last:border-0">
      <div className="label mb-2">{title}</div>
      {children}
    </div>
  );
}

function ShockLab() {
  const { injectShock, injectWeather, injectDisruption } = useMarket();
  const [wx, setWx] = useState('karachi-cyclone');
  const [dz, setDz] = useState('hormuz');
  const [type, setType] = useState('crash');
  const [iso, setIso] = useState('PAK');
  return (
    <Section title="Scenario lab">
      <p className="mb-2 text-xs text-muted">Inject a shock to see alerts, pulses and toasts fire. It only changes the market on this device; use <b>Back to live</b> to return.</p>
      <div className="space-y-2">
        <select className="input py-1.5 text-xs" value={type} onChange={(e) => setType(e.target.value)} aria-label="Shock type">
          {Object.entries(SHOCK_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className="input py-1.5 text-xs" value={iso} onChange={(e) => setIso(e.target.value)} aria-label="Shock country">
          {COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.iso3} value={c.iso3}>{c.name}</option>)}
        </select>
        <button type="button" className="btn w-full text-xs" onClick={() => injectShock(type, iso)}>
          <Zap size={13} className="text-warn" /> Simulate shock
        </button>
        <div className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">Weather scenario</div>
        <select className="input py-1.5 text-xs" value={wx} onChange={(e) => setWx(e.target.value)} aria-label="Weather scenario">
          {WEATHER_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button type="button" className="btn w-full text-xs" onClick={() => injectWeather(wx)}>
          <CloudLightning size={13} className="text-accent" /> Simulate weather
        </button>
        <div className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">Logistics disruption</div>
        <select className="input py-1.5 text-xs" value={dz} onChange={(e) => setDz(e.target.value)} aria-label="Logistics disruption">
          {ROUTE_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button type="button" className="btn w-full text-xs" onClick={() => injectDisruption(dz)}>
          <Truck size={13} className="text-down" /> Simulate disruption
        </button>
      </div>
    </Section>
  );
}

function PhoneAlertsShortcut({ onClose }) {
  const { notifyPrefs, setTab } = useMarket();
  const st = notifyStatus(notifyPrefs);
  const tone = { up: 'text-up', down: 'text-down', muted: 'text-muted' }[st.tone];
  return (
    <Section title="Phone alerts">
      <button
        type="button"
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-raised px-3 py-2 text-left hover:border-accent/50"
        onClick={() => { setTab('alerts'); onClose?.(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
      >
        <Smartphone size={16} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">Notify my phone</span>
          <span className={`block truncate text-[11px] ${tone}`}>{st.label}</span>
        </span>
        <ChevronRight size={14} className="text-faint" />
      </button>
    </Section>
  );
}

export default function FilterBar({ open, onClose }) {
  const { metric, setMetric, region, setRegion, sector, setSector, rangeId, setRange, palette, setPalette, weatherType, setWeatherType, transportMode, setTransportMode, riskLevel, setRiskLevel } = useMarket();

  const body = (
    <div className="flex h-full flex-col overflow-y-auto scroll-thin">
      <Section title="Map metric">
        <div className="space-y-1">
          {METRIC_LIST.map((m) => {
            const I = METRIC_ICONS[m.id];
            const on = metric === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${on ? 'border-accent/50 bg-accent/10' : 'border-transparent hover:bg-raised'}`}
              >
                <I size={15} className={`mt-0.5 shrink-0 ${on ? 'text-accent' : 'text-faint'}`} />
                <span>
                  <span className={`block text-sm font-medium ${on ? 'text-fg' : 'text-muted'}`}>{m.label}</span>
                  {on && <span className="block text-[11px] leading-snug text-muted">{m.desc}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Time range">
        <Segmented options={RANGES} value={rangeId} onChange={setRange} className="w-full [&>button]:flex-1" />
      </Section>
      <Section title="Region">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`chip ${region === 'all' ? 'chip-on' : ''}`} onClick={() => setRegion('all')}><Globe2 size={12} /> World</button>
          {REGIONS.map((r) => (
            <button key={r} type="button" className={`chip ${region === r ? 'chip-on' : ''}`} onClick={() => setRegion(r)}>{r}</button>
          ))}
        </div>
      </Section>
      <Section title="Sector">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`chip ${sector === 'all' ? 'chip-on' : ''}`} onClick={() => setSector('all')}>All sectors</button>
          {SECTORS.map((s) => (
            <button key={s.id} type="button" className={`chip ${sector === s.id ? 'chip-on' : ''}`} onClick={() => setSector(s.id)}>{s.name}</button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">Applies to <b>Market growth</b> and <b>Sector demand</b> on the map.</p>
      </Section>
      <Section title="Weather event type">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`chip ${weatherType === 'all' ? 'chip-on' : ''}`} onClick={() => setWeatherType('all')}>All</button>
          {WEATHER_TYPE_LIST.map((t) => (
            <button key={t.id} type="button" className={`chip ${weatherType === t.id ? 'chip-on' : ''}`} onClick={() => setWeatherType(t.id)}><span aria-hidden>{t.icon}</span>{t.label}</button>
          ))}
        </div>
      </Section>
      <Section title="Transport mode">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`chip ${transportMode === 'all' ? 'chip-on' : ''}`} onClick={() => setTransportMode('all')}>All modes</button>
          {MODES.map((m) => (
            <button key={m.id} type="button" className={`chip ${transportMode === m.id ? 'chip-on' : ''}`} onClick={() => setTransportMode(m.id)}><span aria-hidden>{m.icon}</span>{m.label}</button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">Filters avoid zones on the maps.</p>
      </Section>
      <Section title="Route risk level">
        <Segmented
          options={[{ id: 'watch', label: 'All' }, { id: 'warning', label: '🟠 Warning +' }, { id: 'critical', label: '🔴 Critical' }]}
          value={riskLevel}
          onChange={setRiskLevel}
          className="w-full [&>button]:flex-1"
        />
      </Section>
      <Section title="Map colours">
        <Segmented
          options={[{ id: 'standard', label: 'Green / Red' }, { id: 'cvd', label: 'Colour-blind safe' }]}
          value={palette}
          onChange={setPalette}
          className="w-full [&>button]:flex-1"
        />
        <p className="mt-2 flex items-center gap-1 text-[11px] text-muted"><Eye size={11} /> Blue/red diverging scale for CVD readers.</p>
      </Section>
      <PhoneAlertsShortcut onClose={onClose} />
      <ShockLab />
    </div>
  );

  // Slide-out drawer on every screen size (like the phone app). Stays mounted briefly
  // after closing so it can slide back out.
  const [shown, setShown] = useState(open);
  const panel = useRef(null);
  const opener = useRef(null);
  useEffect(() => {
    if (open) {
      opener.current = document.activeElement;
      setShown(true);
      return undefined;
    }
    const t = setTimeout(() => setShown(false), 260);
    opener.current?.focus?.();
    return () => clearTimeout(t);
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => panel.current?.querySelector('button')?.focus(), 60);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll('button, select, input, [tabindex="0"]');
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  if (!shown && !open) return null;
  const visible = open && shown;
  return (
    <div className="fixed inset-0 z-[1400]">
      <button
        type="button"
        tabIndex={-1}
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 motion-reduce:transition-none ${visible ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
        aria-label="Close filters"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        className={`absolute inset-y-0 left-0 w-[86%] max-w-xs border-r border-line bg-panel shadow-2xl transition-transform duration-[250ms] ease-out motion-reduce:transition-none sm:max-w-sm ${visible ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <span className="card-title">Filters</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close filters"><X size={15} /></button>
        </div>
        <div className="flex h-[calc(100%-3.25rem)] flex-col">
          <ResetFilters />
          <div className="min-h-0 flex-1">{body}</div>
        </div>
      </div>
    </div>
  );
}
