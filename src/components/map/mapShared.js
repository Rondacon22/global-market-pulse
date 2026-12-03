/**
 * Shared by the Main map and the Weather map: the same base map, one remembered view,
 * and live pan/zoom sync when both are on screen.
 */
import L from 'leaflet';
import { GEO } from '../../data/geo';
import { COUNTRY_BY_ISO3 } from '../../data/countries';
import { CITIES } from '../../data/cities';
import { ZONE_BY_ID } from '../../data/weather';

export const HOME = { center: [22, 15], zoom: 2 };
const BIG = new Set(['RUS', 'USA', 'CAN', 'CHN', 'BRA', 'AUS']);
const SMALL = new Set(['SGP', 'QAT', 'ISR', 'ARE', 'CHE', 'NLD', 'LKA']);

// The last view either map showed. Kept for the session so switching maps (or tabs)
// keeps the same place and zoom.
let view = (() => {
  try { return JSON.parse(sessionStorage.getItem('gmp.mapView')) || null; } catch { return null; }
})();
const saveView = () => { try { sessionStorage.setItem('gmp.mapView', JSON.stringify(view)); } catch { /* private mode */ } };
export const sharedView = () => view;

/** Same projection, limits and zoom behaviour for both maps. */
export function createBaseMap(el) {
  const start = view || HOME;
  return L.map(el, {
    center: start.center,
    zoom: start.zoom,
    minZoom: 2,
    maxZoom: 8,
    worldCopyJump: false,
    maxBounds: [[-75, -220], [86, 220]],
    zoomSnap: 0.25,
    attributionControl: false,
  });
}

/** Country outlines with the same borders on both maps. */
export function countryLayer(options) {
  return L.geoJSON(GEO, {
    ...options,
    style: options.style || (() => ({ weight: 0.6, color: '#0b1424', fillOpacity: 0.85, className: 'country-path' })),
  });
}
export const borderColor = (theme) => (theme === 'light' ? '#ffffff' : '#0b1424');
export const landFill = (theme) => (theme === 'dark' ? '#16213a' : '#d5dbe5');

/* ------------------------------ pan/zoom sync ------------------------------ */

const linked = new Set();
let syncing = false;

/**
 * Remember this map's view and mirror its pan/zoom on any other linked map.
 * Returns an unlink function.
 */
export function linkMap(map) {
  linked.add(map);
  const follow = () => {
    if (syncing) return;
    const c = map.getCenter();
    const z = map.getZoom();
    view = { center: [c.lat, c.lng], zoom: z };
    if (linked.size < 2) return;
    syncing = true;
    try {
      linked.forEach((other) => { if (other !== map) other.setView(c, z, { animate: false }); });
    } finally {
      syncing = false;
    }
  };
  const done = () => { follow(); saveView(); };
  map.on('move zoom', follow);
  map.on('moveend', done);
  // A newly shown map joins at the other map's view.
  if (view) map.setView(view.center, view.zoom, { animate: false });
  return () => { map.off('move zoom', follow); map.off('moveend', done); linked.delete(map); };
}

/** Back to the whole world, on every linked map. */
export function resetView(map) {
  map.flyTo(HOME.center, HOME.zoom, { duration: 0.6 });
}

/* ------------------------------ fly-to requests ------------------------------ */

let lastFly = null;
/**
 * A search or list click asks the map to fly somewhere. Only the first map to see a
 * request handles it (the other follows through the sync), and a map that mounts later
 * doesn't replay an old request.
 */
export function claimFly(req) {
  if (!req || req.nonce === lastFly) return false;
  lastFly = req.nonce;
  // Requests carry Date.now(); an old one (made while another tab was open) is ignored.
  return Date.now() - req.nonce < 5000;
}

export function flyTarget(req, sim) {
  if (req.type === 'country') {
    const c = COUNTRY_BY_ISO3[req.id];
    return c && { center: [c.lat, c.lng], zoom: BIG.has(c.iso3) ? 3 : SMALL.has(c.iso3) ? 5.5 : 4.25 };
  }
  if (req.type === 'city') {
    const c = CITIES.find((x) => x.id === req.id);
    return c && { center: [c.lat, c.lng], zoom: 6 };
  }
  if (req.type === 'weather') {
    const ev = sim.weatherLog.find((e) => e.id === req.id);
    const zone = ev && ZONE_BY_ID[ev.zone];
    return zone && { center: [zone.lat, zone.lng], zoom: ev.type === 'cyclone' ? 4.5 : 5 };
  }
  return null;
}
