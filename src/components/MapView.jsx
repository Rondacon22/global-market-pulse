import { TIPS, EMPTY } from '../onboarding/content';
import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GEO } from '../data/geo';
import { Map as MapIcon, Maximize2, CloudSun, Truck } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_NUMERIC, COUNTRY_BY_ISO3, COUNTRIES, flagEmoji } from '../data/countries';
import { CITIES } from '../data/cities';
import { SECTOR_BY_ID } from '../data/sectors';
import { METRICS, metricValue, formatMetric, stockScaleFor, fastMoveDirection, cityFastMove, pctChange } from '../engine/metrics';
import { heatColor, legendStops, STATUS } from '../utils/colors';
import { Card } from './ui';
import TimeSlider from './TimeSlider';
import { WEATHER_ZONES, ZONE_BY_ID, WEATHER_TYPES, WEATHER_TYPE_LIST } from '../data/weather';
import { zoneWeather, zoneForecast, eventStatus, cyclonePosition, cycloneTrack, assessImpact, eventLabel, eventConfidence } from '../engine/weather';
import { tickDate } from '../utils/format';
import { avoidZones } from '../engine/disruptions';
import { drawAvoidZones } from './mapLayers';

const BIG = new Set(['RUS', 'USA', 'CAN', 'CHN', 'BRA', 'AUS']);
const SMALL = new Set(['SGP', 'QAT', 'ISR', 'ARE', 'CHE', 'NLD', 'LKA']);

function scaleFor(metric, rangeDays) {
  return metric === 'stock' ? stockScaleFor(rangeDays) : METRICS[metric].scale;
}

export default function MapView() {
  const m = useMarket();
  const {
    sim, metric, sector, region, range, cursorIdx, windowStart, version, theme, palette,
    selection, select, flyTo, activeAlerts, weatherOn, setWeatherOn, N,
    avoidOn, setAvoidOn, weatherType, transportMode, riskLevel, setTab,
  } = m;
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const geoRef = useRef(null);
  const cityLayerRef = useRef(null);
  const pulseLayerRef = useRef(null);
  const wxLayerRef = useRef(null);
  const azLayerRef = useRef(null);
  const cityMarkers = useRef({});
  const live = useRef({});
  const cardRef = useRef(null);

  const scale = scaleFor(metric, range.days);
  const metricDef = METRICS[metric];
  const colorOpts = { goodHigh: metricDef.goodHigh, theme, palette };

  const values = useMemo(() => {
    const out = {};
    COUNTRIES.forEach((c) => { out[c.iso3] = metricValue(sim, c.iso3, metric, cursorIdx, { windowStart, sector }); });
    return out;
  }, [sim, metric, cursorIdx, windowStart, sector, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const alertByIso = useMemo(() => {
    const out = {};
    activeAlerts.forEach((a) => {
      const rank = { watch: 1, warning: 2, critical: 3 }[a.severity];
      if (!out[a.iso3] || out[a.iso3].rank < rank) out[a.iso3] = { rank, severity: a.severity, alert: a };
    });
    return out;
  }, [activeAlerts]);

  // Keep latest values in a ref for Leaflet callbacks (tooltips).
  live.current = { values, metric, metricDef, sector, alertByIso, sim, cursorIdx, range, select, theme };

  // ---- init map once ----
  useEffect(() => {
    const map = L.map(elRef.current, {
      center: [22, 15],
      zoom: 2,
      minZoom: 2,
      maxZoom: 8,
      worldCopyJump: false,
      maxBounds: [[-75, -220], [86, 220]],
      zoomSnap: 0.25,
      attributionControl: false,
      preferCanvas: false,
    });
    mapRef.current = map;

    geoRef.current = L.geoJSON(GEO, {
      style: () => ({ weight: 0.6, color: '#0b1424', fillOpacity: 0.85, className: 'country-path' }),
      onEachFeature: (feat, layer) => {
        const meta = COUNTRY_BY_NUMERIC[feat.id];
        layer.feature.properties.iso3 = meta?.iso3;
        layer.bindTooltip(() => {
          const cur = live.current;
          if (!meta) return `<div class="text-xs"><b>${feat.properties.name}</b><div style="opacity:.7">Not tracked</div></div>`;
          const v = cur.values[meta.iso3];
          const c = cur.sim.countries[meta.iso3];
          const d1 = pctChange(c.hist.stock, cur.cursorIdx, 1);
          const al = cur.alertByIso[meta.iso3];
          const label = cur.metric === 'demand' || (cur.metric === 'growth' && cur.sector !== 'all')
            ? `${cur.metricDef.label}${cur.sector !== 'all' ? ` · ${SECTOR_BY_ID[cur.sector].name}` : ''}`
            : cur.metricDef.label;
          return `
            <div style="min-width:180px">
              <div style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px">${flagEmoji(meta.iso2)} ${meta.name}</div>
              <div style="opacity:.65;font-size:11px;margin-bottom:6px">${meta.region}</div>
              <div style="display:flex;justify-content:space-between;gap:12px"><span style="opacity:.7">${label}</span><b class="num">${formatMetric(cur.metric, v)}</b></div>
              <div style="display:flex;justify-content:space-between;gap:12px"><span style="opacity:.7">${meta.stockIndex} (1d)</span><b class="num" style="color:${d1 >= 0 ? STATUS.up : STATUS.down}">${d1 >= 0 ? '▲ +' : '▼ '}${d1.toFixed(2)}%</b></div>
              ${al ? `<div style="margin-top:6px;font-size:11px;color:${STATUS[al.severity]}">● ${al.alert.metric} alert (${al.severity})</div>` : ''}
              <div style="margin-top:6px;font-size:10px;opacity:.55">Click for details</div>
            </div>`;
        }, { sticky: true, className: 'gmp-tip', direction: 'top', offset: [0, -8] });
        layer.on({
          mouseover: (e) => { if (meta) e.target.setStyle({ weight: 1.6, color: '#7dd3fc' }); },
          mouseout: (e) => { if (meta) e.target.setStyle({ weight: 0.6, color: live.current.theme === 'light' ? '#ffffff' : '#0b1424' }); },
          click: () => { if (meta) live.current.select({ type: 'country', id: meta.iso3 }, { fly: false }); },
        });
      },
    }).addTo(map);

    map.createPane('weather');
    map.getPane('weather').style.zIndex = 420; // above countries, below markers
    map.createPane('avoid');
    map.getPane('avoid').style.zIndex = 415;
    azLayerRef.current = L.layerGroup().addTo(map);
    wxLayerRef.current = L.layerGroup().addTo(map);
    pulseLayerRef.current = L.layerGroup().addTo(map);
    cityLayerRef.current = L.layerGroup().addTo(map);

    CITIES.forEach((city) => {
      const marker = L.marker([city.lat, city.lng], { riseOnHover: true, keyboard: true, title: city.name, icon: L.divIcon({ className: '', iconSize: [14, 14] }) });
      marker.bindTooltip(() => {
        const cur = live.current;
        const st = cur.sim.cities[city.id];
        const ch5 = pctChange(st.hist, cur.cursorIdx, 5);
        const country = COUNTRY_BY_ISO3[city.iso3];
        return `
          <div style="min-width:170px">
            <div style="font-weight:600;font-size:13px">📍 ${city.name}</div>
            <div style="opacity:.65;font-size:11px;margin-bottom:6px">${country.name} · ${city.tier} ${city.specialty.toLowerCase()} hub</div>
            <div style="display:flex;justify-content:space-between;gap:12px"><span style="opacity:.7">Market activity (5d)</span><b class="num" style="color:${ch5 >= 0 ? STATUS.up : STATUS.down}">${ch5 >= 0 ? '▲ +' : '▼ '}${ch5.toFixed(2)}%</b></div>
            <div style="display:flex;justify-content:space-between;gap:12px"><span style="opacity:.7">Metro pop.</span><b class="num">${city.populationM.toFixed(1)}M</b></div>
          </div>`;
      }, { className: 'gmp-tip', direction: 'top', offset: [0, -10] });
      marker.on('click', () => live.current.select({ type: 'city', id: city.id }, { fly: false }));
      marker.addTo(cityLayerRef.current);
      cityMarkers.current[city.id] = marker;
    });

    const onZoom = () => {
      elRef.current?.classList.toggle('labels-on', map.getZoom() >= 2.75);
      elRef.current?.classList.toggle('labels-all', map.getZoom() >= 4);
    };
    map.on('zoomend', onZoom);
    onZoom();

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current);
    return () => { ro.disconnect(); map.remove(); };
  }, []);

  // ---- restyle countries, flash alerts ----
  useEffect(() => {
    const border = theme === 'light' ? '#ffffff' : '#0b1424';
    const selIso = selection?.type === 'country' ? selection.id : selection?.type === 'city' ? CITIES.find((c) => c.id === selection.id)?.iso3 : null;
    geoRef.current.eachLayer((layer) => {
      const iso = layer.feature.properties.iso3;
      const tracked = !!iso;
      const inRegion = !tracked || region === 'all' || COUNTRY_BY_ISO3[iso].region === region;
      const fill = tracked ? heatColor(values[iso], scale, colorOpts) : (theme === 'dark' ? '#16213a' : '#d5dbe5');
      layer.setStyle({
        fillColor: fill,
        fillOpacity: tracked ? (inRegion ? (weatherOn ? 0.62 : 0.88) : 0.18) : (theme === 'dark' ? 0.55 : 0.6),
        color: border,
        weight: 0.6,
      });
      const el = layer.getElement?.();
      if (el) {
        const al = tracked ? alertByIso[iso] : null;
        el.classList.toggle('flash-critical', al?.severity === 'critical');
        el.classList.toggle('flash-warning', al?.severity === 'warning');
        el.classList.toggle('selected-path', !!iso && iso === selIso);
        if (iso === selIso) layer.bringToFront();
      }
    });
  }, [values, scale, theme, palette, region, alertByIso, selection, weatherOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- city pins + fast-move pulses ----
  useEffect(() => {
    CITIES.forEach((city) => {
      const dir = cityFastMove(sim, city.id, cursorIdx);
      const ch = pctChange(sim.cities[city.id].hist, cursorIdx, 5);
      const al = alertByIso[city.iso3];
      const color = al && al.rank >= 2 ? STATUS[al.severity] : ch >= 0 ? STATUS.up : STATUS.down;
      const dim = region !== 'all' && COUNTRY_BY_ISO3[city.iso3].region !== region;
      const cls = ['city-pin', city.tier === 'Global' ? 'global' : '', dir !== 0 ? 'pulse' : '', al && al.rank >= 2 ? 'flash' : ''].join(' ');
      const icon = L.divIcon({
        className: '',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div class="${cls}" style="--pin:${color};opacity:${dim ? 0.3 : 1}"><span class="ring"></span><span class="ring r2"></span><span class="core"></span>
          <span class="city-label absolute left-4 -top-0.5 ${city.tier === 'Global' ? '' : 'minor'}">${city.name}</span></div>`,
      });
      cityMarkers.current[city.id].setIcon(icon);
    });

    const layer = pulseLayerRef.current;
    layer.clearLayers();
    COUNTRIES.forEach((c) => {
      if (region !== 'all' && c.region !== region) return;
      const dir = fastMoveDirection(sim, c.iso3, cursorIdx);
      if (!dir) return;
      L.marker([c.lat, c.lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ className: '', iconSize: [10, 10], iconAnchor: [5, 5], html: `<div class="country-pulse" style="--pin:${dir > 0 ? STATUS.up : STATUS.down}"><span></span><span></span></div>` }),
      }).addTo(layer);
    });
  }, [sim, cursorIdx, version, alertByIso, region]);

  // ---- region focus ----
  useEffect(() => {
    const map = mapRef.current;
    if (region === 'all') {
      map.flyTo([22, 15], 2, { duration: 0.8 });
      return;
    }
    const pts = COUNTRIES.filter((c) => c.region === region).map((c) => [c.lat, c.lng]);
    map.flyToBounds(L.latLngBounds(pts).pad(0.35), { duration: 0.8, maxZoom: 4.5 });
  }, [region]);

  // ---- weather layer: zone conditions + severe-weather overlays at the slider's day ----
  useEffect(() => {
    const layer = wxLayerRef.current;
    layer.clearLayers();
    if (!weatherOn) return;
    const T = sim.tick - (N - 1 - cursorIdx);
    const fmt = (t) => tickDate(t, sim.tick);
    const known = sim.weatherLog.filter((e) => e.tAnn <= T);
    const selId = selection?.type === 'weather' ? selection.id : null;
    const openEvent = (ev) => live.current.select({ type: 'weather', id: ev.id }, { fly: false });

    const eventTip = (ev) => {
      const imp = assessImpact(ev);
      const st = eventStatus(ev, T);
      const top = imp.items.slice(0, 3).map((i) => `${i.label} ${i.dir > 0 ? '↑' : '↓'} ${i.pct[0]}–${i.pct[1]}${i.kind === 'price' ? ' pp' : '%'}`).join('<br/>');
      return `<div style="min-width:200px">
        <div style="font-weight:600;font-size:13px">${WEATHER_TYPES[ev.type].icon} ${eventLabel(ev)} · ${ZONE_BY_ID[ev.zone].name}</div>
        <div style="opacity:.7;font-size:11px;margin:2px 0 6px">${st === 'active' ? 'Under way' : `Forecast · ${Math.round(eventConfidence(ev, T) * 100)}% confidence`} · ${fmt(ev.tStart)}–${fmt(ev.tEnd)}</div>
        <div style="font-size:11px;line-height:1.5">${top}</div>
        <div style="margin-top:6px;font-size:11px;font-weight:600;color:${imp.color}">${imp.score} impact</div>
        <div style="margin-top:4px;font-size:10px;opacity:.55">Click for the full impact card</div></div>`;
    };

    // Severe-weather overlays
    sim.weatherLog.forEach((ev) => {
      const st = eventStatus(ev, T);
      if (st !== 'forecast' && st !== 'active') return;
      if (weatherType !== 'all' && ev.type !== weatherType) return;
      const zone = ZONE_BY_ID[ev.zone];
      const def = WEATHER_TYPES[ev.type];
      const sel = ev.id === selId ? ' wx-selected' : '';
      if (ev.type === 'cyclone') {
        const track = cycloneTrack(ev);
        const nowPos = cyclonePosition(ev, T);
        const split = Math.max(1, Math.round((T - ev.tAnn) * 4) + 1);
        L.polyline(track.slice(0, split), { pane: 'weather', color: def.color, weight: 3, opacity: 0.9, className: `wx-track-past${sel}`, interactive: false }).addTo(layer);
        L.polyline(track.slice(split - 1), { pane: 'weather', color: def.color, weight: 2, opacity: 0.85, dashArray: '6 6', className: 'wx-track', interactive: false }).addTo(layer);
        for (let d = 1; T + d <= ev.tEnd; d += 1) {
          L.circle(cyclonePosition(ev, T + d), { pane: 'weather', radius: (70 + 55 * d) * 1000, color: def.color, weight: 1, opacity: 0.35, fillOpacity: 0.06, interactive: false }).addTo(layer);
        }
        const size = Math.round(26 + 22 * ev.intensity);
        L.marker(nowPos, {
          pane: 'weather',
          icon: L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2], html: `<div class="wx-cyclone${sel}" style="font-size:${size}px;line-height:1">🌀</div>` }),
        }).bindTooltip(eventTip(ev), { className: 'gmp-tip', direction: 'top', offset: [0, -size / 2] }).on('click', () => openEvent(ev)).addTo(layer);
        return;
      }
      const radius = zone.radiusKm * 1000 * (0.75 + 0.5 * ev.intensity);
      L.circle([zone.lat, zone.lng], {
        pane: 'weather',
        radius,
        color: def.color,
        weight: st === 'active' ? 2 : 1.5,
        dashArray: st === 'active' ? null : '5 6',
        fillColor: def.color,
        fillOpacity: st === 'active' ? 0.3 : 0.08,
        className: `wx-area wx-${ev.type} wx-${st}${sel}`,
      }).bindTooltip(eventTip(ev), { className: 'gmp-tip', sticky: true }).on('click', () => openEvent(ev)).addTo(layer);
    });

    // Current conditions for every zone (major ones always; the rest when zoomed in)
    WEATHER_ZONES.forEach((zone) => {
      const w = zoneWeather(zone, T, known);
      const ev = w.eventId ? known.find((e) => e.id === w.eventId) : known.find((e) => e.zone === zone.id && eventStatus(e, T) === 'forecast');
      const fc = zoneForecast(zone, T, sim.weatherLog, 7);
      const strip = fc.slice(1).map((d) => `<div style="text-align:center;min-width:26px"><div style="font-size:9px;opacity:.6">${tickDate(d.tick, sim.tick, 'weekday')}</div><div>${d.icon}</div><div style="font-size:10px">${d.tMax}°</div></div>`).join('');
      const tip = `<div style="min-width:230px">
        <div style="font-weight:600;font-size:13px">${w.icon} ${zone.name}</div>
        <div style="opacity:.7;font-size:11px;margin-bottom:6px">${w.condition} · ${w.tMax}° / ${w.tMin}° · rain ${w.rain} mm${w.snow ? ` · snow ${w.snow} cm` : ''} · wind ${w.wind} km/h</div>
        ${ev ? `<div style="font-size:11px;margin-bottom:6px;color:${assessImpact(ev).color}">● ${eventLabel(ev)} ${eventStatus(ev, T) === 'active' ? 'under way' : `from ${fmt(ev.tStart)}`}</div>` : ''}
        <div style="font-size:10px;opacity:.6;margin-bottom:2px">7-day forecast</div>
        <div style="display:flex;gap:4px">${strip}</div></div>`;
      const cls = `wx-chip ${ev && (weatherType === 'all' || ev.type === weatherType) ? 'wx-chip-event' : 'minor'}`;
      L.marker([zone.lat, zone.lng], {
        pane: 'weather',
        keyboard: false,
        icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="${cls}">${w.icon}<b>${w.tMax}°</b></div>` }),
      }).bindTooltip(tip, { className: 'gmp-tip', direction: 'top', offset: [0, -14] })
        .on('click', () => { if (ev) openEvent(ev); })
        .addTo(layer);
    });
  }, [weatherOn, cursorIdx, version, selection, sim, N, weatherType]);

  // ---- avoid zones (logistics) ----
  useEffect(() => {
    const layer = azLayerRef.current;
    layer.clearLayers();
    if (!avoidOn) return;
    const T = sim.tick - (N - 1 - cursorIdx);
    drawAvoidZones(layer, avoidZones(sim, T, { mode: transportMode, minLevel: riskLevel }), {
      pane: 'avoid', fmtDate: (t) => tickDate(t, sim.tick), onClick: () => setTab('routes'),
    });
  }, [avoidOn, cursorIdx, version, sim, N, transportMode, riskLevel, setTab]);

  // ---- fly to selection from search / lists ----
  useEffect(() => {
    if (!flyTo) return;
    const map = mapRef.current;
    if (flyTo.type === 'country') {
      const c = COUNTRY_BY_ISO3[flyTo.id];
      map.flyTo([c.lat, c.lng], BIG.has(c.iso3) ? 3 : SMALL.has(c.iso3) ? 5.5 : 4.25, { duration: 0.9 });
    } else if (flyTo.type === 'city') {
      const c = CITIES.find((x) => x.id === flyTo.id);
      map.flyTo([c.lat, c.lng], 6, { duration: 0.9 });
    } else if (flyTo.type === 'weather') {
      const ev = sim.weatherLog.find((e) => e.id === flyTo.id);
      const zone = ev && ZONE_BY_ID[ev.zone];
      if (zone) map.flyTo([zone.lat, zone.lng], ev.type === 'cyclone' ? 4.5 : 5, { duration: 0.9 });
    }
  }, [flyTo]);

  const stops = legendStops(scale, colorOpts);
  const legendTitle = `${metricDef.label}${(metric === 'demand' || metric === 'growth') && sector !== 'all' ? ` · ${SECTOR_BY_ID[sector].name}` : ''}`;
  const fmtTick = (v) => (metric === 'demand' ? v.toFixed(0) : `${v > 0 && metric !== 'inflation' ? '+' : ''}${v}${metric === 'inflation' && v === scale.max ? '+' : ''}%`);

  const exportRows = () => COUNTRIES.map((c) => ({
    country: c.name, iso3: c.iso3, region: c.region, metric: legendTitle, value: values[c.iso3],
    alert: alertByIso[c.iso3]?.severity || '',
  }));

  return (
    <Card
      ref={cardRef}
      title="Live market map"
      info={TIPS.map}
      subtitle={`${legendTitle}${weatherOn ? ' + weather' : ''} · ${m.isLive ? 'live' : 'replay'} · click any country, city or storm`}
      icon={MapIcon}
      exportName={`map-${metric}`}
      exportRows={exportRows}
      bodyClass="p-0"
      actions={(
        <>
        <button
          type="button"
          data-no-export="true"
          onClick={() => setWeatherOn((v) => !v)}
          aria-pressed={weatherOn}
          title="Show weather: current conditions, 7-day forecasts and severe-weather overlays"
          className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors ${weatherOn ? 'border-accent/60 bg-accent/15 text-fg' : 'border-line bg-raised text-muted hover:text-fg'}`}
        >
          <CloudSun size={13} className={weatherOn ? 'text-accent' : ''} /> Weather
        </button>
        <button
          type="button"
          data-no-export="true"
          onClick={() => setAvoidOn((v) => !v)}
          aria-pressed={avoidOn}
          title="Show avoid zones: areas unsafe or slow for logistics"
          className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors ${avoidOn ? 'border-accent/60 bg-accent/15 text-fg' : 'border-line bg-raised text-muted hover:text-fg'}`}
        >
          <Truck size={13} className={avoidOn ? 'text-accent' : ''} /> <span className="hidden sm:inline">Logistics</span>
        </button>
        <button type="button" className="icon-btn h-7 w-7" title="Reset view" aria-label="Reset map view" data-no-export="true" onClick={() => mapRef.current.flyTo([22, 15], 2, { duration: 0.6 })}>
          <Maximize2 size={13} />
        </button>
        </>
      )}
    >
      <div className="relative">
        <div ref={elRef} className="gmp-map h-[380px] w-full sm:h-[480px] xl:h-[540px]" aria-label="Interactive world map" />
        {/* Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] w-[min(280px,calc(100%-24px))] rounded-lg border border-line bg-panel/90 px-3 py-2 shadow-lg backdrop-blur">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-fg">
            <span className="truncate">{legendTitle}</span>
            <span className="shrink-0 font-normal text-faint">{metricDef.unit}</span>
          </div>
          <div className="h-2.5 rounded-full" style={{ background: `linear-gradient(90deg, ${stops.join(',')})` }} />
          <div className="num mt-1 flex justify-between text-[10px] text-muted">
            <span>{fmtTick(scale.min)}</span>
            {scale.mid != null && <span>{fmtTick(scale.mid)}</span>}
            <span>{fmtTick(scale.max)}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full ring-2 ring-up/60" style={{ background: STATUS.up }} /> fast rise</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full ring-2 ring-down/60" style={{ background: STATUS.down }} /> fast drop</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm border-2 border-down" /> alert</span>
          </div>
          {avoidOn && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line/70 pt-1.5 text-[10px] text-muted">
              <span className="font-semibold text-fg">Avoid zones</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: '#eab308' }} />Watch</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: '#f97316' }} />Warning</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: '#ef4444' }} />Critical</span>
            </div>
          )}
          {weatherOn && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line/70 pt-1.5 text-[10px] text-muted">
              {WEATHER_TYPE_LIST.map((t) => (
                <span key={t.id} className="flex items-center gap-1"><span aria-hidden>{t.icon}</span>{t.label}</span>
              ))}
              <span className="w-full text-faint">Dashed outline = forecast · filled = under way</span>
            </div>
          )}
        </div>
      </div>
      <TimeSlider />
    </Card>
  );
}
