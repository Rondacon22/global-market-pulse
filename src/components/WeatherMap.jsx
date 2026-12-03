import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CloudSun, Maximize2, Thermometer, CloudRain, Wind, Cloud, AlertTriangle, MapPin } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_NUMERIC } from '../data/countries';
import { WEATHER_ZONES, ZONE_BY_ID, WEATHER_TYPES, WEATHER_TYPE_LIST } from '../data/weather';
import { zoneWeather, zoneForecast, eventStatus, cyclonePosition, cycloneTrack, assessImpact, eventLabel, eventConfidence } from '../engine/weather';
import { fieldContext, weatherAt, colorFor, scalePos, gradientCss, SCALES } from '../engine/weatherField';
import { tickDate } from '../utils/format';
import { TIPS } from '../onboarding/content';
import { Card } from './ui';
import { createBaseMap, countryLayer, borderColor, landFill, linkMap, resetView, claimFly, flyTarget } from './map/mapShared';
import MapLegend, { MapBadge } from './map/MapLegend';

const FIELDS = [
  { id: 'temp', label: 'Temperature', short: 'Temp', icon: Thermometer },
  { id: 'rain', label: 'Precipitation', short: 'Rain', icon: CloudRain },
  { id: 'wind', label: 'Wind', short: 'Wind', icon: Wind },
  { id: 'cloud', label: 'Clouds', short: 'Clouds', icon: Cloud },
];
const OVERLAYS = [
  { id: 'hazards', label: 'Severe weather', short: 'Storms', icon: AlertTriangle },
  { id: 'points', label: 'Forecast points', short: 'Points', icon: MapPin },
];
const DEFAULT_LAYERS = { field: 'temp', hazards: true, points: true };
const loadLayers = () => {
  try { return { ...DEFAULT_LAYERS, ...JSON.parse(localStorage.getItem('gmp.wxLayers')) }; } catch { return DEFAULT_LAYERS; }
};

const wrapLng = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;
const COMPASS = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
const towards = (rad) => COMPASS[Math.round((((rad / (Math.PI / 4)) % 8) + 8) % 8) % 8];
const fromDir = (rad) => towards(rad + Math.PI);

/** Draws the chosen weather field on map tiles; wind adds direction arrows. */
const FieldLayer = L.GridLayer.extend({
  createTile(coords) {
    const tile = document.createElement('canvas');
    const size = this.getTileSize();
    tile.width = size.x;
    tile.height = size.y;
    const { kind, getCtx, theme } = this.options;
    const ctx = getCtx();
    if (!ctx) return tile;
    const map = this._map;
    const origin = coords.scaleBy(size);
    const step = 8;
    const n = size.x / step + 1;
    const small = document.createElement('canvas');
    small.width = n;
    small.height = n;
    const sctx = small.getContext('2d');
    const img = sctx.createImageData(n, n);
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const ll = map.unproject(origin.add([i * step, j * step]), coords.z);
        const w = weatherAt(ctx, Math.max(-85, Math.min(85, ll.lat)), wrapLng(ll.lng));
        const [r, g, b, a] = colorFor(kind, w[kind]);
        const o = (j * n + i) * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = Math.round(a * 255);
      }
    }
    sctx.putImageData(img, 0, 0);
    const c = tile.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.drawImage(small, 0, 0, n, n, -step / 2, -step / 2, n * step, n * step);

    if (kind === 'wind') {
      c.strokeStyle = theme === 'light' ? 'rgba(15,23,42,.75)' : 'rgba(241,245,249,.8)';
      c.lineWidth = 1.4;
      const gap = 48;
      for (let y = gap / 2; y < size.y; y += gap) {
        for (let x = gap / 2; x < size.x; x += gap) {
          const ll = map.unproject(origin.add([x, y]), coords.z);
          const w = weatherAt(ctx, Math.max(-85, Math.min(85, ll.lat)), wrapLng(ll.lng));
          const len = 7 + Math.min(1, w.wind / 80) * 9;
          const dx = Math.cos(w.windDir) * len;
          const dy = -Math.sin(w.windDir) * len; // screen y points down
          c.beginPath();
          c.moveTo(x - dx, y - dy);
          c.lineTo(x + dx, y + dy);
          const ang = Math.atan2(dy, dx);
          c.lineTo(x + dx - 5 * Math.cos(ang - 0.5), y + dy - 5 * Math.sin(ang - 0.5));
          c.moveTo(x + dx, y + dy);
          c.lineTo(x + dx - 5 * Math.cos(ang + 0.5), y + dy - 5 * Math.sin(ang + 0.5));
          c.stroke();
        }
      }
    }
    return tile;
  },
});

/**
 * Weather map: its own map with temperature, precipitation, wind or cloud layers,
 * severe-weather areas and forecast points. Loaded only when someone opens it.
 */
export default function WeatherMap({ compact = false }) {
  const { sim, N, cursorIdx, version, theme, selection, select, flyTo, weatherType, isLive } = useMarket();
  const [layers, setLayers] = useState(loadLayers);
  const [probe, setProbe] = useState(null);
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const geoRef = useRef(null);
  const fieldRef = useRef(null);
  const hazardRef = useRef(null);
  const pointsRef = useRef(null);
  const ctxRef = useRef(null);
  const live = useRef({});

  const T = sim.tick - (N - 1 - cursorIdx);
  const ctx = useMemo(() => fieldContext(sim, T), [sim, T, version]); // eslint-disable-line react-hooks/exhaustive-deps
  ctxRef.current = ctx;
  live.current = { select, T };

  useEffect(() => {
    try { localStorage.setItem('gmp.wxLayers', JSON.stringify(layers)); } catch { /* private mode */ }
  }, [layers]);

  // ---- init map once ----
  useEffect(() => {
    const map = createBaseMap(elRef.current);
    mapRef.current = map;
    map.createPane('wxfield');
    map.getPane('wxfield').style.zIndex = 350; // under the country borders
    map.getPane('wxfield').style.pointerEvents = 'none';
    map.createPane('hazards');
    map.getPane('hazards').style.zIndex = 420;

    geoRef.current = countryLayer({
      onEachFeature: (feat, layer) => {
        const meta = COUNTRY_BY_NUMERIC[feat.id];
        layer.bindTooltip(meta ? meta.name : feat.properties.name, { sticky: true, className: 'gmp-tip', direction: 'top', offset: [0, -8] });
        layer.on('click', () => { if (meta) live.current.select({ type: 'country', id: meta.iso3 }, { fly: false }); });
      },
    }).addTo(map);
    hazardRef.current = L.layerGroup().addTo(map);
    pointsRef.current = L.layerGroup().addTo(map);

    // Read-out of the weather under the pointer (or the last tap on touch screens).
    let raf = 0;
    const read = (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const c = ctxRef.current;
        if (!c) return;
        const lat = e.latlng.lat;
        const lng = wrapLng(e.latlng.lng);
        setProbe({ lat, lng, ...weatherAt(c, lat, lng) });
      });
    };
    map.on('mousemove click', read);
    map.on('mouseout', () => setProbe(null));
    const onZoom = () => elRef.current?.classList.toggle('labels-on', map.getZoom() >= 2.75);
    map.on('zoomend', onZoom);
    onZoom();

    const unlink = linkMap(map);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); unlink(); map.remove(); };
  }, []);

  // ---- base map colours follow the theme ----
  useEffect(() => {
    geoRef.current.setStyle({ fillColor: landFill(theme), fillOpacity: theme === 'dark' ? 0.22 : 0.18, color: borderColor(theme), weight: 0.7 });
  }, [theme]);

  // ---- weather field (one at a time, so colours never mix) ----
  useEffect(() => {
    const map = mapRef.current;
    fieldRef.current?.remove();
    fieldRef.current = new FieldLayer({ pane: 'wxfield', kind: layers.field, theme, getCtx: () => ctxRef.current, tileSize: 256, updateWhenZooming: false, keepBuffer: 1 });
    fieldRef.current.addTo(map);
  }, [layers.field, theme]);
  // Redraw when the day changes.
  const drawnFor = useRef(ctx);
  useEffect(() => {
    if (drawnFor.current === ctx) return;
    drawnFor.current = ctx;
    fieldRef.current?.redraw();
  }, [ctx]);

  // ---- severe-weather areas and cyclone tracks ----
  useEffect(() => {
    const layer = hazardRef.current;
    layer.clearLayers();
    if (!layers.hazards) return;
    const fmt = (t) => tickDate(t, sim.tick);
    const selId = selection?.type === 'weather' ? selection.id : null;
    const openEvent = (ev) => live.current.select({ type: 'weather', id: ev.id }, { fly: false });
    const stroke = theme === 'light' ? '#1e1b4b' : '#f5f3ff';
    const eventTip = (ev) => {
      const imp = assessImpact(ev);
      const st = eventStatus(ev, T);
      const top = imp.items.slice(0, 3).map((i) => `${i.label} ${i.dir > 0 ? '↑' : '↓'} ${i.pct[0]}–${i.pct[1]}${i.kind === 'price' ? ' pp' : '%'}`).join('<br/>');
      return `<div style="min-width:200px">
        <div style="font-weight:600;font-size:13px">${WEATHER_TYPES[ev.type].icon} ${eventLabel(ev)} · ${ZONE_BY_ID[ev.zone].name}</div>
        <div style="opacity:.7;font-size:11px;margin:2px 0 6px">${st === 'active' ? 'Under way' : `Forecast · ${Math.round(eventConfidence(ev, T) * 100)}% confidence`} · ${fmt(ev.tStart)}–${fmt(ev.tEnd)}</div>
        <div style="font-size:11px;line-height:1.5">${top}</div>
        <div style="margin-top:6px;font-size:11px;font-weight:600">${imp.score} market impact</div>
        <div style="margin-top:4px;font-size:10px;opacity:.55">Click for the full impact card</div></div>`;
    };

    sim.weatherLog.forEach((ev) => {
      const st = eventStatus(ev, T);
      if (st !== 'forecast' && st !== 'active') return;
      if (weatherType !== 'all' && ev.type !== weatherType) return;
      const zone = ZONE_BY_ID[ev.zone];
      const sel = ev.id === selId ? ' wx-selected' : '';
      if (ev.type === 'cyclone') {
        const track = cycloneTrack(ev);
        const nowPos = cyclonePosition(ev, T);
        const split = Math.max(1, Math.round((T - ev.tAnn) * 4) + 1);
        L.polyline(track.slice(0, split), { pane: 'hazards', color: stroke, weight: 3, opacity: 0.9, className: `wx-track-past${sel}`, interactive: false }).addTo(layer);
        L.polyline(track.slice(split - 1), { pane: 'hazards', color: stroke, weight: 2, opacity: 0.85, dashArray: '6 6', className: 'wx-track', interactive: false }).addTo(layer);
        const size = Math.round(26 + 22 * ev.intensity);
        L.marker(nowPos, {
          pane: 'hazards',
          title: `${eventLabel(ev)}, ${zone.name}`,
          icon: L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2], html: `<div class="wx-cyclone${sel}" style="font-size:${size}px;line-height:1">🌀</div>` }),
        }).bindTooltip(eventTip(ev), { className: 'gmp-tip', direction: 'top', offset: [0, -size / 2] }).on('click', () => openEvent(ev)).addTo(layer);
        return;
      }
      const radius = zone.radiusKm * 1000 * (0.75 + 0.5 * ev.intensity);
      L.circle([zone.lat, zone.lng], {
        pane: 'hazards',
        radius,
        color: stroke,
        weight: st === 'active' ? 2 : 1.5,
        dashArray: st === 'active' ? null : '5 6',
        fillColor: stroke,
        fillOpacity: st === 'active' ? 0.14 : 0.04,
        className: `wx-area wx-${ev.type} wx-${st}${sel}`,
      }).bindTooltip(eventTip(ev), { className: 'gmp-tip', sticky: true }).on('click', () => openEvent(ev)).addTo(layer);
      if (!layers.points) {
        L.marker([zone.lat, zone.lng], {
          pane: 'hazards',
          title: `${eventLabel(ev)}, ${zone.name}`,
          icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="wx-hazard">${WEATHER_TYPES[ev.type].icon}</div>` }),
        }).bindTooltip(eventTip(ev), { className: 'gmp-tip', direction: 'top', offset: [0, -14] }).on('click', () => openEvent(ev)).addTo(layer);
      }
    });
  }, [layers.hazards, layers.points, T, version, selection, sim, weatherType, theme]);

  // ---- forecast points: today's conditions + 7-day forecast per weather region ----
  useEffect(() => {
    const layer = pointsRef.current;
    layer.clearLayers();
    if (!layers.points) return;
    const fmt = (t) => tickDate(t, sim.tick);
    const known = sim.weatherLog.filter((e) => e.tAnn <= T);
    const openEvent = (ev) => live.current.select({ type: 'weather', id: ev.id }, { fly: false });
    WEATHER_ZONES.forEach((zone) => {
      const w = zoneWeather(zone, T, known);
      const ev = w.eventId ? known.find((e) => e.id === w.eventId) : known.find((e) => e.zone === zone.id && eventStatus(e, T) === 'forecast');
      const fc = zoneForecast(zone, T, sim.weatherLog, 7);
      const strip = fc.slice(1).map((d) => `<div style="text-align:center;min-width:26px"><div style="font-size:9px;opacity:.6">${tickDate(d.tick, sim.tick, 'weekday')}</div><div>${d.icon}</div><div style="font-size:10px">${d.tMax}°</div></div>`).join('');
      const tip = `<div style="min-width:230px">
        <div style="font-weight:600;font-size:13px">${w.icon} ${zone.name}</div>
        <div style="opacity:.7;font-size:11px;margin-bottom:6px">${w.condition} · ${w.tMax}° / ${w.tMin}° · rain ${w.rain} mm${w.snow ? ` · snow ${w.snow} cm` : ''} · wind ${w.wind} km/h</div>
        ${ev ? `<div style="font-size:11px;margin-bottom:6px;font-weight:600">⚠ ${eventLabel(ev)} ${eventStatus(ev, T) === 'active' ? 'under way' : `from ${fmt(ev.tStart)}`}</div>` : ''}
        <div style="font-size:10px;opacity:.6;margin-bottom:2px">7-day forecast</div>
        <div style="display:flex;gap:4px">${strip}</div></div>`;
      const flagged = ev && layers.hazards && (weatherType === 'all' || ev.type === weatherType);
      L.marker([zone.lat, zone.lng], {
        keyboard: false,
        icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="wx-chip ${flagged ? 'wx-chip-event' : 'minor'}">${w.icon}<b>${w.tMax}°</b></div>` }),
      }).bindTooltip(tip, { className: 'gmp-tip', direction: 'top', offset: [0, -14] })
        .on('click', () => { if (ev) openEvent(ev); })
        .addTo(layer);
    });
  }, [layers.points, layers.hazards, T, version, sim, weatherType]);

  // ---- fly to selection from search / lists ----
  useEffect(() => {
    if (!claimFly(flyTo)) return;
    const t = flyTarget(flyTo, sim);
    if (t) mapRef.current.flyTo(t.center, t.zoom, { duration: 0.9 });
  }, [flyTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const scale = SCALES[layers.field];
  const field = FIELDS.find((f) => f.id === layers.field);
  const dateLabel = isLive ? 'today' : tickDate(T, sim.tick);
  const exportRows = () => {
    const known = sim.weatherLog.filter((e) => e.tAnn <= T);
    return WEATHER_ZONES.map((z) => {
      const w = zoneWeather(z, T, known);
      return { region: z.name, country: z.iso3, condition: w.condition, max_c: w.tMax, min_c: w.tMin, rain_mm: w.rain, snow_cm: w.snow, wind_kmh: w.wind };
    });
  };
  const fmtVal = (v) => (layers.field === 'temp' ? `${Math.round(v)}°` : `${Math.round(v)}`);

  return (
    <Card
      title="Weather map"
      info={TIPS.weatherMap}
      subtitle={compact ? `${field.label} · ${dateLabel}` : `${field.label} · ${dateLabel} · simulated forecast · click a storm or region for details`}
      icon={CloudSun}
      exportName="weather-map"
      exportRows={exportRows}
      bodyClass="p-0"
      className="h-full"
      actions={(
        <button type="button" className="icon-btn h-7 w-7" title="Reset view" aria-label="Reset weather map view" data-no-export="true" onClick={() => resetView(mapRef.current)}>
          <Maximize2 size={13} />
        </button>
      )}
    >
      <div className="flex items-center gap-2 overflow-x-auto border-b border-line/70 px-3 py-2 scroll-thin" data-no-export="true">
        <div className="inline-flex shrink-0 rounded-lg border border-line bg-raised p-0.5" role="radiogroup" aria-label="Weather layer">
          {FIELDS.map((f) => {
            const on = layers.field === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setLayers((l) => ({ ...l, field: f.id }))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${on ? 'bg-accent/20 text-fg shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.5)]' : 'text-muted hover:text-fg'}`}
              >
                <f.icon size={13} className={on ? 'text-accent' : ''} aria-hidden="true" />
                {compact ? <span title={f.label}>{f.short}</span> : <><span className="sm:hidden">{f.short}</span><span className="hidden sm:inline">{f.label}</span></>}
              </button>
            );
          })}
        </div>
        <span className="h-5 w-px shrink-0 bg-line" aria-hidden="true" />
        {OVERLAYS.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={layers[o.id]}
            onClick={() => setLayers((l) => ({ ...l, [o.id]: !l[o.id] }))}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${layers[o.id] ? 'border-accent/60 bg-accent/15 text-fg' : 'border-line bg-raised text-muted hover:text-fg'}`}
          >
            <o.icon size={13} className={layers[o.id] ? 'text-accent' : ''} aria-hidden="true" /> {compact ? o.short : o.label}
          </button>
        ))}
      </div>
      <div className="relative">
        <div ref={elRef} className="gmp-map wx-map h-[380px] w-full sm:h-[480px] xl:h-[540px]" role="region" aria-label={`Weather map showing ${field.label.toLowerCase()}`} />
        <MapBadge icon={CloudSun}>Weather map</MapBadge>
        {probe && (
          <div className="pointer-events-none absolute right-3 top-12 z-[500] rounded-lg border border-line bg-panel/95 px-2.5 py-1.5 text-[11px] text-muted shadow-md backdrop-blur" aria-hidden="true">
            <div className="num font-semibold text-fg">{Math.abs(probe.lat).toFixed(1)}°{probe.lat >= 0 ? 'N' : 'S'} {Math.abs(probe.lng).toFixed(1)}°{probe.lng >= 0 ? 'E' : 'W'}</div>
            <div className="num">{Math.round(probe.temp)}°C · rain {Math.round(probe.rain)} mm</div>
            <div className="num">wind {Math.round(probe.wind)} km/h from {fromDir(probe.windDir)} · cloud {Math.round(probe.cloud)}%</div>
          </div>
        )}
        <MapLegend title={`${scale.label} (${scale.unit})`}>
          <div className="h-2.5 rounded-full ring-1 ring-line" style={{ background: gradientCss(layers.field) }} />
          <div className="num relative mt-1 h-3 text-[10px] text-muted">
            {scale.ticks.map((v, k) => {
              const pos = scalePos(layers.field, v) * 100;
              const edge = k === 0 ? 'translate-x-0' : k === scale.ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2';
              return <span key={v} className={`absolute ${edge}`} style={{ left: `${pos}%` }}>{fmtVal(v)}</span>;
            })}
          </div>
          {layers.field === 'wind' && <p className="mt-1 text-[10px] text-muted">Arrows show where the wind is blowing.</p>}
          {layers.field === 'rain' && <p className="mt-1 text-[10px] text-muted">Clear areas are dry.</p>}
          {layers.hazards && (
            <div className="mt-1.5 border-t border-line/70 pt-1.5 text-[10px] text-muted">
              <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-fg">Severe weather</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border-2 border-fg bg-fg/20" aria-hidden="true" />under way</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-fg" aria-hidden="true" />forecast</span>
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                {WEATHER_TYPE_LIST.map((t) => <span key={t.id} className="flex items-center gap-1"><span aria-hidden>{t.icon}</span>{t.label}</span>)}
              </div>
            </div>
          )}
        </MapLegend>
      </div>
    </Card>
  );
}
