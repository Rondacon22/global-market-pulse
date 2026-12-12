import { TIPS, EMPTY } from '../onboarding/content';
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowLeftRight, Route as RouteIcon, Star, X, ShieldAlert, Trophy, Clock, Ruler, DollarSign, AlertTriangle, Bookmark, CloudSun } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { PLACES, NODE_BY_ID, MODES, MODE_BY_ID, DISRUPTION_TYPES } from '../data/logistics';
import { GEO } from '../data/geo';
import { planRoutes, fmtHours, routeName, laneStatus } from '../engine/routing';
import { avoidZones, LEVEL_COLOR, LEVEL_RANK } from '../engine/disruptions';
import { tickDate } from '../utils/format';
import { flagEmoji } from '../data/countries';
import { Card, Empty, Segmented, SectionSwitch } from './ui';
import { drawAvoidZones, routePoints, ROUTE_STYLE } from './mapLayers';

const ROLE = {
  recommended: { label: 'Recommended', dot: '🟢', tone: 'text-up', ring: '#16c060' },
  alternative: { label: 'Alternative', dot: '🟡', tone: 'text-warn', ring: '#eab308' },
  avoid: { label: 'Avoid', dot: '🔴', tone: 'text-down', ring: '#ef4444' },
};
const NODE_ICON = (n) => (n.choke ? '🧭' : n.border ? '🛂' : n.port ? '⚓' : n.air ? '✈️' : '📍');
const REGION_ORDER = ['Pakistan', 'South Asia', 'Middle East', 'East Asia', 'Southeast Asia', 'Europe', 'Africa', 'North America', 'Latin America', 'Oceania'];
const flag = (iso2) => (iso2 ? flagEmoji(iso2) : '');

function PlaceSelect({ id, label, value, onChange }) {
  const groups = REGION_ORDER.map((r) => [r, PLACES.filter((p) => p.region === r && !p.choke)]).filter(([, l]) => l.length);
  return (
    <label className="block min-w-0 flex-1" htmlFor={id}>
      <span className="label">{label}</span>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map(([region, list]) => (
          <optgroup key={region} label={region}>
            {list.map((p) => <option key={p.id} value={p.id}>{flag(p.iso2)} {p.name}{p.port ? ' ⚓' : ''}{p.border ? ' 🛂' : ''}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/* --------------------------------- map --------------------------------- */

function RouteMap({ plan, zones, selected, onSelect }) {
  const { theme, sim } = useMarket();
  const el = useRef(null);
  const mapRef = useRef(null);
  const layers = useRef({});

  useEffect(() => {
    const map = L.map(el.current, { center: [25, 60], zoom: 3, minZoom: 2, maxZoom: 9, zoomSnap: 0.25, attributionControl: false, worldCopyJump: false });
    mapRef.current = map;
    layers.current.base = L.geoJSON(GEO, { interactive: false, style: { weight: 0.6, fillOpacity: 1 } }).addTo(map);
    map.createPane('zones').style.zIndex = 410;
    layers.current.zones = L.layerGroup().addTo(map);
    layers.current.routes = L.layerGroup().addTo(map);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); map.remove(); };
  }, []);

  useEffect(() => {
    const dark = theme === 'dark';
    layers.current.base.setStyle({ fillColor: dark ? '#17233a' : '#e4e8ef', color: dark ? '#0b1424' : '#ffffff', weight: 0.6, fillOpacity: 1 });
  }, [theme]);

  useEffect(() => {
    const layer = layers.current.zones;
    layer.clearLayers();
    drawAvoidZones(layer, zones, { pane: 'zones', fmtDate: (t) => tickDate(t, sim.tick) });
  }, [zones, sim.tick]);

  useEffect(() => {
    const layer = layers.current.routes;
    layer.clearLayers();
    if (!plan) return;
    const all = [...plan.avoid, ...plan.routes.slice(1).reverse(), ...plan.routes.slice(0, 1)];
    const bounds = [];
    all.forEach((r) => {
      const pts = routePoints(r);
      pts.forEach((p) => bounds.push(p));
      const isSel = selected ? selected === r.key : r.role === 'recommended';
      const style = ROUTE_STYLE[r.role];
      L.polyline(pts, { ...style, weight: style.weight + (isSel ? 2 : 0), className: `route-line ${r.role === 'avoid' ? 'route-avoid' : ''} ${selected && !isSel ? 'dim' : ''}` })
        .bindTooltip(`<b>${ROLE[r.role].dot} ${ROLE[r.role].label}</b>${r.via ? ` · via ${r.via.name}` : ''}<br/>${fmtHours(r.hours)} · ${Math.round(r.dist).toLocaleString()} km · ${r.costLabel} · risk ${Math.round(r.risk * 100)}%${r.role === 'avoid' && r.reasons[0] ? `<br/><span style="color:#ef4444">${r.reasons[0].reason}</span>` : ''}`, { className: 'gmp-tip', sticky: true })
        .on('click', () => onSelect(r.key))
        .addTo(layer);
    });
    const focus = all.find((r) => (selected ? r.key === selected : r.role === 'recommended')) || all[0];
    if (focus) {
      focus.checkpoints.forEach((n) => {
        L.marker([n.lat, n.lng], { title: n.name, alt: n.name, keyboard: false, icon: L.divIcon({ className: '', iconSize: [12, 12], iconAnchor: [6, 6], html: `<div class="route-node" style="--rc:${ROUTE_STYLE[focus.role].color}"></div>` }) })
          .bindTooltip(`${NODE_ICON(n)} ${n.name}`, { className: 'gmp-tip', direction: 'top' }).addTo(layer);
      });
    }
    [['A', plan.from], ['B', plan.to]].forEach(([label, id]) => {
      const n = NODE_BY_ID[id];
      L.marker([n.lat, n.lng], { title: `${label === 'A' ? 'Origin' : 'Destination'}: ${n.name}`, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="route-end" style="--rc:${label === 'A' ? '#2563eb' : '#0f172a'}">${label}</div>` }) })
        .bindTooltip(`${label === 'A' ? 'Origin' : 'Destination'}: ${n.name}`, { className: 'gmp-tip', direction: 'top' }).addTo(layer);
    });
    if (bounds.length) mapRef.current.fitBounds(L.latLngBounds(bounds).pad(0.15), { maxZoom: 7, animate: true });
  }, [plan, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="h-[360px] w-full rounded-b-xl sm:h-[460px]" aria-label="Route map" />;
}

/* ------------------------------ route card ------------------------------ */

function Metric({ icon: I, label, value, tone = 'text-fg' }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-faint"><I size={10} />{label}</div>
      <div className={`num truncate text-sm font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

function RouteCard({ r, ranked, selected, open, onSelect, nowTick }) {
  const role = ROLE[r.role];
  const badges = [ranked.fastest === r.key && '⚡ Fastest', ranked.cheapest === r.key && '💲 Cheapest', ranked.safest === r.key && '🛡 Lowest risk'].filter(Boolean);
  const riskTone = r.risk >= 0.5 ? 'text-down' : r.risk >= 0.2 ? 'text-warn' : 'text-up';
  return (
    <button
      type="button"
      onClick={() => onSelect(r.key)}
      aria-expanded={open}
      className={`flex h-full w-full flex-col rounded-xl border bg-raised/50 p-3.5 text-left transition-colors hover:border-accent/50 ${selected ? 'border-accent/60 ring-1 ring-accent/40' : 'border-line'}`}
      style={{ boxShadow: `inset 3px 0 0 ${role.ring}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className={`text-xs font-bold uppercase tracking-wider ${role.tone}`}>{role.dot} {role.label}</div>
          <div className="truncate text-sm font-semibold text-fg">{r.via ? `via ${r.via.name}` : 'Direct'}</div>
        </div>
        <div className="flex flex-wrap justify-end gap-1">{badges.map((b) => <span key={b} className="badge bg-accent/10 text-accent ring-1 ring-accent/25">{b}</span>)}</div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <Metric icon={Clock} label="Time" value={fmtHours(r.hours)} tone={r.delayHours >= 12 ? 'text-warn' : 'text-fg'} />
        <Metric icon={Ruler} label="Distance" value={`${Math.round(r.dist).toLocaleString()} km`} />
        <Metric icon={AlertTriangle} label="Delay risk" value={`${Math.round(r.risk * 100)}%`} tone={riskTone} />
        <Metric icon={DollarSign} label="Cost / FEU" value={r.costLabel} />
      </div>
      {r.delayHours >= 1 && <div className="mt-1.5 text-[11px] text-warn">+{fmtHours(r.delayHours)} vs normal conditions</div>}

      {r.reasons.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {r.reasons.slice(0, open ? 3 : 1).map((c) => (
            <li key={c.id} className="flex items-start gap-1.5 text-[11px] text-muted">
              <span aria-hidden>{DISRUPTION_TYPES[c.type]?.icon}</span>
              <span><b style={{ color: LEVEL_COLOR[c.level] }}>{c.label}:</b> {c.reason}</span>
            </li>
          ))}
        </ul>
      )}

      {!open && <span className="mt-auto pt-2.5 text-[11px] font-semibold text-accent">Show weather and stops ›</span>}

      {open && r.weather.length > 0 && (
        <div className="mt-2.5">
          <div className="label mb-1 flex items-center gap-1"><CloudSun size={10} /> Weather along the route</div>
          <div className="flex flex-wrap gap-1">
            {r.weather.slice(0, 6).map(({ zone, w, passTick }) => (
              <span key={zone.id} title={`${zone.name} on ${tickDate(passTick, nowTick)}: ${w.condition}, ${w.tMax}°/${w.tMin}°, rain ${w.rain} mm, wind ${w.wind} km/h`} className={`rounded-md px-1.5 py-0.5 text-[11px] ring-1 ${w.eventId ? 'bg-warn/10 text-warn ring-warn/30' : 'bg-panel text-muted ring-line'}`}>
                {w.icon} {zone.name.split(' (')[0].split(' & ')[0]} {w.tMax}°
              </span>
            ))}
          </div>
        </div>
      )}

      {open && (
      <div className="mt-auto pt-2.5">
        <div className="label mb-1">Checkpoints &amp; ports</div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-muted">
          <span className="font-semibold text-fg">{NODE_BY_ID[r.nodes[0]].name}</span>
          {r.checkpoints.map((n) => <span key={n.id}>→ {NODE_ICON(n)} {n.name}</span>)}
          <span>→ <b className="text-fg">{NODE_BY_ID[r.nodes[r.nodes.length - 1]].name}</b></span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {r.legs.map((l, i) => <span key={i} className="rounded bg-panel px-1.5 py-0.5 text-[10px] text-faint ring-1 ring-line">{MODE_BY_ID[l.mode].icon} {l.name} · {Math.round(l.dist)} km</span>)}
        </div>
      </div>
      )}
    </button>
  );
}

/* ---------------------------- comparison table ---------------------------- */

function Comparison({ plan, selected, onSelect }) {
  const [rankBy, setRankBy] = useState('hours');
  const rows = [...plan.routes, ...plan.avoid].slice().sort((a, b) => (a.role === 'avoid') - (b.role === 'avoid') || a[rankBy] - b[rankBy]);
  return (
    <Card
      title="Route comparison"
      info={TIPS.routeCompare}
      subtitle="Ranked by the option you choose; routes to avoid are listed last"
      icon={Trophy}
      exportName={`routes-${plan.from}-${plan.to}-${plan.mode}`}
      exportRows={() => rows.map((r) => ({ role: r.role, via: r.via?.name || 'Direct', hours: r.hours, distance_km: r.dist, cost_usd: r.cost, delay_risk_pct: r.risk * 100, delay_hours: r.delayHours, reasons: r.reasons.map((x) => x.label).join('; '), checkpoints: r.checkpoints.map((n) => n.name).join(' > ') }))}
      actions={<Segmented options={[{ id: 'hours', label: 'Fastest' }, { id: 'cost', label: 'Cheapest' }, { id: 'risk', label: 'Lowest risk' }]} value={rankBy} onChange={setRankBy} />}
      bodyClass="p-0"
    >
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-[10px] uppercase tracking-wider text-faint">
            <tr><th className="px-4 py-2">#</th><th className="px-2">Route</th><th className="px-2 text-right">Time</th><th className="px-2 text-right">Distance</th><th className="px-2 text-right">Cost</th><th className="px-2 text-right">Delay risk</th><th className="px-4">Notes</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} onClick={() => onSelect(r.key)} className={`cursor-pointer border-t border-line/50 hover:bg-raised ${selected === r.key ? 'bg-accent/5' : ''}`}>
                <td className="num px-4 py-2 text-faint">{r.role === 'avoid' ? '—' : i + 1}</td>
                <td className="px-2 py-2"><span className={`font-semibold ${ROLE[r.role].tone}`}>{ROLE[r.role].dot}</span> <span className="text-fg">{r.via ? `via ${r.via.name}` : 'Direct'}</span></td>
                <td className="num whitespace-nowrap px-2 text-right text-fg">{fmtHours(r.hours)}</td>
                <td className="num whitespace-nowrap px-2 text-right text-muted">{Math.round(r.dist).toLocaleString()} km</td>
                <td className="num whitespace-nowrap px-2 text-right text-muted">{r.costLabel}</td>
                <td className={`num whitespace-nowrap px-2 text-right font-semibold ${r.risk >= 0.5 ? 'text-down' : r.risk >= 0.2 ? 'text-warn' : 'text-up'}`}>{Math.round(r.risk * 100)}%</td>
                <td className="px-4 text-xs text-muted">{[
                  plan.ranked.fastest === r.key && '⚡ fastest', plan.ranked.cheapest === r.key && '💲 cheapest', plan.ranked.safest === r.key && '🛡 lowest risk',
                  r.role === 'avoid' && (r.reasons.map((x) => x.label.toLowerCase()).join(', ') || 'disrupted'),
                ].filter(Boolean).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ------------------------------ saved routes ------------------------------ */

function SavedRoutes({ current }) {
  const { savedRoutes, removeRoute, saveRoute, setPlannerQuery, sim, version, pushState } = useMarket();
  const statuses = useMemo(() => Object.fromEntries(savedRoutes.map((r) => [r.id, laneStatus(sim, r)])), [savedRoutes, sim, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const isSaved = savedRoutes.some((r) => r.from === current.from && r.to === current.to && r.mode === current.mode);
  const chip = {
    ok: 'bg-up/10 text-up ring-up/30', delayed: 'bg-warn/10 text-warn ring-warn/30', rerouted: 'bg-warn/15 text-warn ring-warn/40', blocked: 'bg-down/15 text-down ring-down/30',
  };
  const label = (s) => (s.status === 'ok' ? 'On schedule' : s.status === 'delayed' ? `Delayed +${fmtHours(s.extra)}` : s.status === 'rerouted' ? 'Re-route suggested' : 'Blocked');

  return (
    <Card
      title="Saved routes"
      subtitle={pushState === 'active' ? 'Alerts reach your phone even when the app is closed' : 'You get alerts in the app when conditions change'}
      icon={Bookmark}
      actions={(
        <span className="flex items-center gap-1.5">
          <button type="button" className="chip" disabled={isSaved} onClick={() => saveRoute(current)} title="Save the route shown in the planner">
            <Star size={11} className={isSaved ? 'fill-warn text-warn' : ''} /> {isSaved ? 'Saved' : 'Save current'}
          </button>
        </span>
      )}
      bodyClass="p-2"
    >
      {savedRoutes.length === 0 && <Empty>{EMPTY.savedRoutes}</Empty>}
      <ul className="space-y-1">
        {savedRoutes.map((r) => {
          const s = statuses[r.id];
          return (
            <li key={r.id} className="group flex items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-raised">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setPlannerQuery({ from: r.from, to: r.to, mode: r.mode })}>
                <div className="truncate text-sm font-medium text-fg">{MODE_BY_ID[r.mode].icon} {routeName(r)}</div>
                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <span className={`badge ring-1 ${chip[s.status]}`}>{label(s)}</span>
                  {s.best && <span className="num">{fmtHours(s.best.hours)} · via {s.best.via?.name || 'direct'}</span>}
                </div>
              </button>
              <button type="button" className="text-faint opacity-60 hover:text-down group-hover:opacity-100" onClick={() => removeRoute(r.id)} aria-label={`Remove ${routeName(r)}`}><X size={14} /></button>
            </li>
          );
        })}
      </ul>
      {savedRoutes.length > 5 && <p className="px-2.5 pt-1 text-[10px] text-faint">The first 5 saved routes are also watched by the alert server for phone notifications.</p>}
    </Card>
  );
}

/* ------------------------------ avoid zones list ------------------------------ */

function AvoidList({ zones }) {
  const { sim } = useMarket();
  const sorted = zones.slice().sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
  return (
    <Card
      title="Avoid zones"
      info={TIPS.avoidZones}
      subtitle={`${zones.length} areas unsafe or slow for logistics right now`}
      icon={ShieldAlert}
      exportName="avoid-zones"
      exportRows={() => sorted.map((z) => ({ type: z.label, name: z.name, level: z.level, modes: z.modes.join('|'), reason: z.reason, until: z.source === 'weather' ? tickDate(z.tEnd, sim.tick) : 'ongoing' }))}
      bodyClass="p-2"
    >
      {sorted.length === 0 && <Empty>No avoid zones match the current filters.</Empty>}
      <ul className="max-h-[420px] space-y-1 overflow-y-auto scroll-thin" tabIndex={0} aria-label="Avoid zones">
        {sorted.map((z) => (
          <li key={z.id} className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-raised">
            <span className="mt-0.5 text-base" aria-hidden>{DISRUPTION_TYPES[z.type]?.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-medium text-fg">{z.label}</span>
                <span className="truncate text-muted">{z.name}</span>
              </div>
              <div className="text-[11px] leading-snug text-muted">{z.reason}</div>
              <div className="mt-0.5 text-[10px] text-faint">{z.modes.map((m) => MODE_BY_ID[m].icon).join(' ')} · {z.source === 'weather' ? `until ${tickDate(z.tEnd, sim.tick)}` : 'ongoing'}</div>
            </div>
            <span className="badge shrink-0 capitalize" style={{ color: `color-mix(in srgb, ${LEVEL_COLOR[z.level]} 45%, rgb(var(--fg)))`, background: `${LEVEL_COLOR[z.level]}1f` }}>{z.level}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* --------------------------------- panel --------------------------------- */

const SECTIONS = [
  { id: 'options', label: 'Route options' },
  { id: 'compare', label: 'Side-by-side table' },
  { id: 'avoid', label: 'Places to avoid' },
];

export default function RoutePlanner() {
  const { sim, version, plannerQuery: q, setPlannerQuery, transportMode, setTransportMode, riskLevel } = useMarket();
  const [selected, setSelected] = useState(null);
  const set = (patch) => { setSelected(null); setPlannerQuery({ ...q, ...patch }); };

  const plan = useMemo(() => planRoutes(sim, q), [sim, q, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const zones = useMemo(() => avoidZones(sim, sim.tick, { mode: transportMode === 'all' ? 'all' : q.mode, minLevel: riskLevel }), [sim, version, transportMode, q.mode, riskLevel]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = plan?.routes[0];
  const hasRoutes = !!plan && (plan.routes.length > 0 || plan.avoid.length > 0);
  const [section, setSection] = useState('options');

  return (
    <div className="space-y-4">
      <Card title="Smart route planner" subtitle="Fastest and safest routes using current and forecast conditions" icon={RouteIcon}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <PlaceSelect id="rp-from" label="Origin" value={q.from} onChange={(v) => set({ from: v })} />
          <button type="button" className="icon-btn -my-2 h-9 w-9 self-end lg:my-0 lg:mb-0.5 lg:h-10 lg:w-10" onClick={() => set({ from: q.to, to: q.from })} aria-label="Swap origin and destination" title="Swap"><ArrowLeftRight size={15} /></button>
          <PlaceSelect id="rp-to" label="Destination" value={q.to} onChange={(v) => set({ to: v })} />
          <div>
            <span className="label">Transport mode</span>
            <Segmented
              size="md"
              options={MODES.map((m) => ({ id: m.id, label: `${m.icon} ${m.label}` }))}
              value={q.mode}
              onChange={(m) => { set({ mode: m }); if (transportMode !== 'all') setTransportMode(m); }}
            />
          </div>
        </div>
        {plan && best && (
          <p className="mt-3 rounded-lg border border-up/30 bg-up/5 px-3 py-2 text-sm text-fg">
            <b className="text-up">🟢 Go via {best.via?.name || 'the direct route'}:</b> {fmtHours(best.hours)}, {Math.round(best.dist).toLocaleString()} km, {best.costLabel} per 40-ft container, {Math.round(best.risk * 100)}% delay risk.
            {plan.avoid.length > 0 && <span className="text-muted"> Avoid {plan.avoid.map((r) => `via ${r.via?.name || 'direct'} (${(r.reasons[0]?.label || 'disrupted').toLowerCase()})`).join(' and ')}.</span>}
          </p>
        )}
        {plan && !best && <p className="mt-3 rounded-lg border border-down/30 bg-down/5 px-3 py-2 text-sm text-down">No open {MODE_BY_ID[q.mode].label.toLowerCase()} route right now. Try another transport mode.</p>}
        {!plan && <p className="mt-3 text-sm text-muted">Choose two different places.</p>}
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={plan ? `${routeName(q)} · ${MODE_BY_ID[q.mode].label}` : 'Route map'}
          subtitle="🟢 recommended · 🟡 alternatives · 🔴 dashed = avoid · shaded = avoid zones"
          icon={RouteIcon}
          bodyClass="p-0"
          exportName={`route-map-${q.from}-${q.to}`}
        >
          <RouteMap plan={plan} zones={zones} selected={selected} onSelect={setSelected} />
        </Card>
        <SavedRoutes current={q} />
      </div>

      <SectionSwitch label="Route sections" options={hasRoutes ? SECTIONS : SECTIONS.filter((x) => x.id === 'avoid')} value={hasRoutes ? section : 'avoid'} onChange={setSection} />

      {hasRoutes && section === 'options' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {[...plan.routes, ...plan.avoid].map((r) => (
            <RouteCard key={r.key} r={r} ranked={plan.ranked} selected={selected === r.key} open={(selected ?? best?.key) === r.key} onSelect={setSelected} nowTick={sim.tick} />
          ))}
        </div>
      )}
      {hasRoutes && section === 'compare' && <Comparison plan={plan} selected={selected} onSelect={setSelected} />}
      {(section === 'avoid' || !hasRoutes) && <AvoidList zones={zones} />}
      <p className="text-[11px] text-faint">
        Simulated network and disruptions. Costs are per 40-ft container (or 20 t by air) and move with fuel and freight prices. Connect Google Maps or Mapbox Directions (road), MarineTraffic (shipping) and FlightAware (air) via src/services/adapters/routing.js.
      </p>
    </div>
  );
}
