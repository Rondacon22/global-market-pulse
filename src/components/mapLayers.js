/** Leaflet drawing helpers shared by the main map and the route planner map. */
import L from 'leaflet';
import { NODE_BY_ID, ROAD, MODE_BY_ID, DISRUPTION_TYPES } from '../data/logistics';
import { COUNTRY_BY_ISO3 } from '../data/countries';
import { LEVEL_COLOR } from '../engine/disruptions';

const LEVEL_LABEL = { watch: 'Watch', warning: 'Warning', critical: 'Critical' };

/** Unwrap longitudes so lines crossing the date line take the short way. */
export function unwrap(pts) {
  const out = [];
  let prev = null;
  pts.forEach((p) => {
    let { lng } = p;
    if (prev != null) {
      while (lng - prev > 180) lng -= 360;
      while (prev - lng > 180) lng += 360;
    }
    out.push([p.lat, lng]);
    prev = lng;
  });
  return out;
}

function zoneTip(z, fmtDate) {
  const modes = z.modes.map((m) => MODE_BY_ID[m]?.icon || '').join(' ');
  return `<div style="min-width:210px;max-width:260px">
    <div style="font-weight:600;font-size:13px">${DISRUPTION_TYPES[z.type]?.icon || '⚠️'} ${z.label} · ${z.name}</div>
    <div style="font-size:11px;margin:2px 0 6px;color:${LEVEL_COLOR[z.level]}">● ${LEVEL_LABEL[z.level]} · affects ${modes}</div>
    <div style="font-size:11px;line-height:1.45;opacity:.85">${z.reason}</div>
    <div style="font-size:10px;opacity:.6;margin-top:6px">${z.tStart > z.tAnn && fmtDate(z.tStart) ? `From ${fmtDate(z.tStart)} · ` : ''}${z.source === 'weather' ? `Forecast until ${fmtDate(z.tEnd)}` : 'Expected to last several days'}</div>
  </div>`;
}

/** Draw avoid zones (weather + disruptions) into a layer group. */
export function drawAvoidZones(layer, zones, { fmtDate = () => '', onClick, pane } = {}) {
  zones.forEach((z) => {
    const color = LEVEL_COLOR[z.level];
    const opts = pane ? { pane } : {};
    const tip = zoneTip(z, fmtDate);
    let shape;
    if (z.radiusKm) {
      shape = L.circle([z.lat, z.lng], {
        ...opts, radius: z.radiusKm * 1000, color, weight: 2, dashArray: '8 6', fillColor: color, fillOpacity: 0.1,
        className: `az-zone az-${z.level}`,
      });
    } else if (z.edge) {
      const road = ROAD.find(([a, b]) => (a === z.edge[0] && b === z.edge[1]) || (a === z.edge[1] && b === z.edge[0]));
      const a = NODE_BY_ID[road ? road[0] : z.edge[0]];
      const b = NODE_BY_ID[road ? road[1] : z.edge[1]];
      shape = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { ...opts, color, weight: 6, opacity: 0.85, dashArray: '2 8', lineCap: 'round', className: `az-edge az-${z.level}` });
    } else {
      const c = z.nodeId ? NODE_BY_ID[z.nodeId] : COUNTRY_BY_ISO3[z.iso3];
      if (!c) return;
      shape = L.marker([c.lat, c.lng], {
        ...opts,
        icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="az-node az-${z.level}" style="--az:${color}">${DISRUPTION_TYPES[z.type]?.icon || '⚠️'}</div>` }),
      });
    }
    shape.bindTooltip(tip, { className: 'gmp-tip', sticky: !!z.radiusKm }).addTo(layer);
    if (onClick) shape.on('click', () => onClick(z));
  });
}

export const ROUTE_STYLE = {
  recommended: { color: '#16c060', weight: 6, opacity: 0.95 },
  alternative: { color: '#eab308', weight: 4, opacity: 0.9 },
  avoid: { color: '#ef4444', weight: 3, opacity: 0.9, dashArray: '8 8' },
};

/** Points for a route: concatenated edge geometry in travel order. */
export function routePoints(route) {
  const pts = [];
  route.path.forEach((s) => {
    const seg = s.e.a === s.u ? s.e.pts : s.e.pts.slice().reverse();
    seg.forEach((p, i) => { if (i > 0 || !pts.length) pts.push(p); });
  });
  return unwrap(pts);
}
