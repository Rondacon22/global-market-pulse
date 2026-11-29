/**
 * Routing & logistics data adapters — plug-in points for live data.
 *
 * The planner uses a simulated network and disruptions (src/engine/routing.js,
 * src/engine/disruptions.js) so the app and the alert server agree. To go live, call these
 * adapters on the alert server (keys stay secret there) and convert their output with the
 * helpers below:
 *   - road travel times  → override edge times in buildGraph()            (Google / Mapbox)
 *   - port congestion    → disruptions { type: 'congestion', nodeId, severity }   (MarineTraffic)
 *   - flight delays      → disruptions { type: 'strike'|'congestion', modes: ['air'] } (FlightAware)
 *
 * Server env vars: GOOGLE_MAPS_KEY, MAPBOX_TOKEN, MARINETRAFFIC_KEY, FLIGHTAWARE_KEY.
 */
import { getJson } from './http';

/* ---------------- Google Maps Routes API (road) ---------------- */
// https://developers.google.com/maps/documentation/routes
export async function googleRoadRoute(from, to, key) {
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.travelAdvisory',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
      destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      computeAlternativeRoutes: true,
    }),
  });
  const j = await res.json();
  return (j.routes || []).map((r) => ({ hours: parseInt(r.duration, 10) / 3600, km: r.distanceMeters / 1000, polyline: r.polyline?.encodedPolyline }));
}

/* ---------------- Mapbox Directions API (road) ---------------- */
// https://docs.mapbox.com/api/navigation/directions/
export async function mapboxRoadRoute(from, to, token) {
  const j = await getJson(`https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from.lng},${from.lat};${to.lng},${to.lat}?alternatives=true&geometries=geojson&overview=simplified&access_token=${token}`);
  return (j.routes || []).map((r) => ({ hours: r.duration / 3600, km: r.distance / 1000, geometry: r.geometry }));
}

/* ---------------- MarineTraffic (shipping) ---------------- */
// https://servicedocs.marinetraffic.com/  (port congestion / expected arrivals)
export async function marineTrafficPortCongestion(portId, key) {
  const j = await getJson(`https://services.marinetraffic.com/api/expectedarrivals/${key}/portid:${portId}/protocol:jsono`);
  const waiting = Array.isArray(j) ? j.length : 0;
  return { vesselsExpected: waiting };
}

/** Turn a port's expected-arrivals count into a congestion disruption (0 = none). */
export function congestionFromArrivals(nodeId, vesselsExpected, normal = 40) {
  const severity = Math.max(0, Math.min(1, (vesselsExpected - normal) / (normal * 1.5)));
  return severity < 0.3 ? null : { type: 'congestion', nodeId, severity, modes: ['sea'] };
}

/* ---------------- FlightAware AeroAPI (air) ---------------- */
// https://www.flightaware.com/aeroapi/portal/documentation
export async function flightAwareAirportDelays(icao, key) {
  const res = await fetch(`https://aeroapi.flightaware.com/aeroapi/airports/${icao}/delays`, { headers: { 'x-apikey': key } });
  const j = await res.json();
  return (j.delays || []).map((d) => ({ category: d.category, colour: d.color, minutes: d.delay_secs / 60, reasons: d.reasons?.map((r) => r.reason) || [] }));
}

/** Turn airport delay data into an air disruption for a node. */
export function airDelayDisruption(nodeId, delays) {
  const worst = Math.max(0, ...delays.map((d) => d.minutes));
  if (worst < 45) return null;
  return { type: 'congestion', nodeId, severity: Math.min(1, worst / 240), modes: ['air'] };
}
