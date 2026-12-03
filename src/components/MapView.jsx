import { TIPS, EMPTY } from '../onboarding/content';
import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Map as MapIcon, Maximize2, Truck } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_NUMERIC, COUNTRY_BY_ISO3, COUNTRIES, flagEmoji } from '../data/countries';
import { CITIES } from '../data/cities';
import { SECTOR_BY_ID } from '../data/sectors';
import { METRICS, metricValue, formatMetric, stockScaleFor, fastMoveDirection, cityFastMove, pctChange } from '../engine/metrics';
import { heatColor, legendStops, STATUS } from '../utils/colors';
import { Card } from './ui';
import { tickDate } from '../utils/format';
import { avoidZones } from '../engine/disruptions';
import { drawAvoidZones } from './mapLayers';
import { createBaseMap, countryLayer, borderColor, landFill, linkMap, resetView, claimFly, flyTarget, HOME } from './map/mapShared';
import MapLegend, { MapBadge } from './map/MapLegend';

function scaleFor(metric, rangeDays) {
  return metric === 'stock' ? stockScaleFor(rangeDays) : METRICS[metric].scale;
}

/**
 * Main map: market colours, cities, fast-move pulses, alerts and logistics avoid zones.
 * Weather lives on its own map (WeatherMap.jsx) so the two don't compete for attention.
 */
export default function MapView({ compact = false }) {
  const m = useMarket();
  const {
    sim, metric, sector, region, range, cursorIdx, windowStart, version, theme, palette,
    selection, select, flyTo, activeAlerts, N,
    avoidOn, setAvoidOn, transportMode, riskLevel, setTab,
  } = m;
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const geoRef = useRef(null);
  const cityLayerRef = useRef(null);
  const pulseLayerRef = useRef(null);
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
    const map = createBaseMap(elRef.current);
    mapRef.current = map;

    geoRef.current = countryLayer({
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
          mouseout: (e) => { if (meta) e.target.setStyle({ weight: 0.6, color: borderColor(live.current.theme) }); },
          click: () => { if (meta) live.current.select({ type: 'country', id: meta.iso3 }, { fly: false }); },
        });
      },
    }).addTo(map);

    map.createPane('avoid');
    map.getPane('avoid').style.zIndex = 415;
    azLayerRef.current = L.layerGroup().addTo(map);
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

    const unlink = linkMap(map);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current);
    return () => { ro.disconnect(); unlink(); map.remove(); };
  }, []);

  // ---- restyle countries, flash alerts ----
  useEffect(() => {
    const border = borderColor(theme);
    const selIso = selection?.type === 'country' ? selection.id : selection?.type === 'city' ? CITIES.find((c) => c.id === selection.id)?.iso3 : null;
    geoRef.current.eachLayer((layer) => {
      const iso = layer.feature.properties.iso3;
      const tracked = !!iso;
      const inRegion = !tracked || region === 'all' || COUNTRY_BY_ISO3[iso].region === region;
      const fill = tracked ? heatColor(values[iso], scale, colorOpts) : landFill(theme);
      layer.setStyle({
        fillColor: fill,
        fillOpacity: tracked ? (inRegion ? 0.88 : 0.18) : (theme === 'dark' ? 0.55 : 0.6),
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
  }, [values, scale, theme, palette, region, alertByIso, selection]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // ---- region focus (only when the region filter changes, not when the map opens) ----
  const shownRegion = useRef(region);
  useEffect(() => {
    if (shownRegion.current === region) return;
    shownRegion.current = region;
    const map = mapRef.current;
    if (region === 'all') {
      map.flyTo(HOME.center, HOME.zoom, { duration: 0.8 });
      return;
    }
    const pts = COUNTRIES.filter((c) => c.region === region).map((c) => [c.lat, c.lng]);
    map.flyToBounds(L.latLngBounds(pts).pad(0.35), { duration: 0.8, maxZoom: 4.5 });
  }, [region]);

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
    // Weather events open on the Weather map, which handles their fly-to itself.
    if (flyTo?.type === 'weather' || !claimFly(flyTo)) return;
    const t = flyTarget(flyTo, sim);
    if (t) mapRef.current.flyTo(t.center, t.zoom, { duration: 0.9 });
  }, [flyTo]); // eslint-disable-line react-hooks/exhaustive-deps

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
      title="Main map"
      info={TIPS.map}
      subtitle={compact ? `${legendTitle} · ${m.isLive ? 'live' : 'replay'}` : `Markets & logistics · ${legendTitle} · ${m.isLive ? 'live' : 'replay'} · click any country or city`}
      icon={MapIcon}
      exportName={`map-${metric}`}
      exportRows={exportRows}
      bodyClass="p-0"
      className="h-full"
      actions={(
        <>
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
        <button type="button" className="icon-btn h-7 w-7" title="Reset view" aria-label="Reset map view" data-no-export="true" onClick={() => resetView(mapRef.current)}>
          <Maximize2 size={13} />
        </button>
        </>
      )}
    >
      <div className={`relative ${compact ? 'h-full' : ''}`}>
        <div ref={elRef} className={`gmp-map w-full ${compact ? 'h-full min-h-[540px]' : 'h-[380px] sm:h-[480px] xl:h-[540px]'}`} role="region" aria-label="Main map: markets, cities, alerts and logistics" />
        <MapBadge icon={MapIcon}>Main map</MapBadge>
        <MapLegend title={`${legendTitle} (${metricDef.unit})`}>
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
        </MapLegend>
      </div>
    </Card>
  );
}
