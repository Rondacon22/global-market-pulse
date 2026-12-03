/**
 * Builds the compact live-data snapshot sent with each question, and carries out the
 * action tags the model may add to its reply. Keeping the snapshot small keeps each
 * question cheap on the free Workers AI allowance.
 */
import { COUNTRIES, REGIONS } from '../data/countries';
import { PLACES } from '../data/logistics';
import { METRICS } from '../engine/metrics';
import { resolveCountry, resolvePlace } from './tools';

const MAX_CHARS = 6500;
const has = (q, re) => re.test(q);

const COUNTRY_WORDS = COUNTRIES.map((c) => [c, [c.name.toLowerCase()]]);
const EXTRA_COUNTRY = { uk: 'GBR', britain: 'GBR', usa: 'USA', america: 'USA', uae: 'ARE', emirates: 'ARE', turkey: 'TUR', korea: 'KOR', russia: 'RUS' };

function countriesIn(q, original = '') {
  const found = [];
  // ISO3 codes only when written in capitals ("PAK"), so words like "are" or "can" don't match.
  COUNTRIES.forEach((c) => { const m = original.match(new RegExp(`\\b${c.iso3}\\b`)); if (m) found.push([m.index, c]); });
  COUNTRY_WORDS.forEach(([c, words]) => {
    const at = Math.min(...words.map((w) => { const m = q.match(new RegExp(`\\b${w}\\b`)); return m ? m.index : Infinity; }));
    if (Number.isFinite(at) && !found.some(([, x]) => x.iso3 === c.iso3)) found.push([at, c]);
  });
  Object.entries(EXTRA_COUNTRY).forEach(([w, iso]) => {
    const m = q.match(new RegExp(`\\b${w}\\b`));
    if (m && !found.some(([, c]) => c.iso3 === iso)) found.push([m.index, resolveCountry(iso)]);
  });
  return found.sort((a, b) => a[0] - b[0]).map(([, c]) => c);
}

const PLACE_WORDS = PLACES.filter((p) => !p.choke && !p.wp).map((p) => [p, p.name.toLowerCase().split(/ \(|–|—/)[0].trim()])
  .concat([['dxb', 'dubai'], ['dxb', 'jebel ali'], ['bom', 'mumbai'], ['nyc', 'new york'], ['lax', 'los angeles'], ['sgn', 'ho chi minh'], ['bkk', 'bangkok'], ['jkt', 'jakarta'], ['pkg', 'kuala lumpur'], ['tyo', 'tokyo']].map(([id, w]) => [PLACES.find((p) => p.id === id), w]));

function placesIn(q) {
  const hits = [];
  PLACE_WORDS.forEach(([p, w]) => {
    const m = q.match(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
    if (m && !hits.some((h) => h.p.id === p.id)) hits.push({ at: m.index, p });
  });
  return hits.sort((a, b) => a.at - b.at).map((h) => h.p);
}

function modeIn(q, a, b) {
  if (has(q, /\b(air|fly|flight|plane|airfreight)\b/)) return 'air';
  if (has(q, /\b(rail|train|railway)\b/)) return 'rail';
  if (has(q, /\b(road|truck|lorry|drive|driving|highway|motorway)\b/)) return 'road';
  if (has(q, /\b(sea|ship|vessel|ocean|boat|maritime)\b/)) return 'sea';
  return a.port && b.port ? 'sea' : 'road';
}

/** Collect the data relevant to `question` (plus a little about the screen). */
export function buildContext(question, prior, handlers) {
  const q = ` ${question.toLowerCase()} `;
  const followUp = ` ${(prior || '').toLowerCase()} `; // previous user question, for "and what about…" follow-ups
  const data = {};
  const state = handlers.get_app_state();
  data.screen = { tab: state.tab, map: state.map, market_status: state.market_status, active_alerts: state.active_alerts, phone_alerts: state.phone_alerts, route_planner: state.route_planner };

  let countries = countriesIn(q, question);
  if (!countries.length && has(q, /\b(it|there|this country|that country)\b/)) countries = countriesIn(followUp, prior || '');
  const places = placesIn(q);
  const routeish = has(q, /\b(route|routes|ship|shipping|send|deliver|delivery|truck|freight|cargo|transport|logistics|fly|rail|train|fastest way|get .* to)\b/);

  if (places.length >= 2 && (routeish || has(q, /\bfrom\b.*\bto\b/))) {
    const [a, b] = places;
    const mode = modeIn(q, a, b);
    data.route = handlers.plan_route({ from: a.id, to: b.id, mode, show: false });
    countries = countries.filter((c) => c.iso3 !== a.iso3 && c.iso3 !== b.iso3);
  } else if (routeish || has(q, /\b(avoid zone|disrupt|port|congestion|strike|border)\b/)) {
    data.saved_routes = state.saved_routes;
    data.alerts = handlers.get_alerts({ category: 'route', limit: 5 }).alerts;
  }

  countries.slice(0, 2).forEach((c) => {
    const d = handlers.get_country({ country: c.iso3 });
    delete d.watched;
    d.sectors_by_growth = d.sectors_by_growth.slice(0, 4);
    d.active_alerts = d.active_alerts.slice(0, 3).map((a) => `${a.severity}: ${a.what} ${a.change}${a.unit === '%' ? '%' : ` ${a.unit}`} (${a.window})`);
    d.weather_risks = d.weather_risks.slice(0, 2).map((w) => `${w.event} at ${w.place}, ${w.status}, ${w.impact} impact: ${w.effects.slice(0, 3).join('; ')}`);
    (data.countries ||= []).push(d);
  });

  if (has(q, /\b(demograph|population|age|youth|young|income|urban|rural|education|gender|women|internet|smartphone)/)) {
    const c = countries[0] || resolveCountry(state.selection?.type === 'country' ? state.selection.id : '');
    if (c) data.demographics = handlers.get_demographics({ country: c.iso3 });
  }
  if (has(q, /\b(weather|storm|cyclone|typhoon|hurricane|flood|heat|drought|snow|rain|monsoon|frost|cold)/)) {
    data.weather = handlers.get_weather({}).events.slice(0, 6).map((w) => ({ ...w, effects: w.effects.slice(0, 3) }));
  }
  if (has(q, /\b(commodit|price|wheat|corn|rice|cotton|coffee|cocoa|sugar|palm|oil|gas|crude|brent|freight)/)) {
    data.commodities = handlers.get_commodities().commodities;
  }
  if (has(q, /\b(alert|alerts|warning|critical|risk|risks)\b/) && !data.alerts) {
    data.alerts = handlers.get_alerts({ limit: 6 }).alerts.map((a) => `${a.severity} ${a.category}: ${a.place} — ${a.what}. ${a.why}`);
  }
  const region = REGIONS.find((r) => q.includes(` ${r.toLowerCase()}`));
  if (region || has(q, /\b(market|markets|sector|sectors|sentiment|gain|gaining|declin|best|worst|overview|picture|economy|growth|stocks?|perform|trend|invest)/) || !Object.keys(data).some((k) => k !== 'screen')) {
    const m = handlers.get_market_overview({ region: region || 'all' });
    data.market = { ...m, top_countries: m.top_countries.slice(0, 3), bottom_countries: m.bottom_countries.slice(0, 3) };
  }

  let s = JSON.stringify(data);
  // Trim the biggest parts if the snapshot is too large for a cheap request.
  for (const k of ['commodities', 'weather', 'market', 'demographics', 'alerts']) {
    if (s.length <= MAX_CHARS) break;
    delete data[k];
    s = JSON.stringify(data);
  }
  return s.slice(0, MAX_CHARS);
}

/* ------------------------------ actions ------------------------------ */

const TAG = /\[\[\s*([a-z]+)\s*(?::\s*([^\]]*))?\]\]/gi;
const TAB_MAP = { map: 'overview', overview: 'overview', weather: 'weather', routes: 'routes', route: 'routes', sectors: 'sectors', demographics: 'demographics', compare: 'compare', alerts: 'alerts' };

/** Text with action tags (and a half-written one at the end of a stream) removed. */
export function stripTags(text) {
  return text.replace(TAG, '').replace(/\[\[[^\]]*$/, '').replace(/\n{3,}/g, '\n\n').trimEnd();
}

/** Carry out the tags in a finished reply. Returns short labels of what was done. */
export function runActions(text, handlers) {
  const done = [];
  const tags = [...text.matchAll(TAG)].slice(0, 3);
  tags.forEach(([, rawName, rawArg = '']) => {
    const name = rawName.toLowerCase();
    const arg = rawArg.trim();
    try {
      if (name === 'open' && TAB_MAP[arg.toLowerCase()]) {
        handlers.open_view({ tab: TAB_MAP[arg.toLowerCase()] });
        done.push(`Opened ${arg.toLowerCase() === 'map' ? 'the live map' : `the ${arg.toLowerCase()} tab`}`);
      } else if (name === 'country') {
        const c = resolveCountry(arg);
        if (c) { handlers.open_view({ country: c.iso3 }); done.push(`Opened ${c.name} on the map`); }
      } else if (name === 'route') {
        const m = arg.match(/^([^>]+)>([^:]+):(road|sea|air|rail)$/i);
        if (m) {
          const a = resolvePlace(m[1]);
          const b = resolvePlace(m[2]);
          if (a && b) {
            handlers.plan_route({ from: a.id, to: b.id, mode: m[3].toLowerCase(), show: true });
            done.push(`Opened ${a.name} → ${b.name} in the route planner`);
          }
        }
      } else if (name === 'layer') {
        const [layer, onoff = 'on'] = arg.toLowerCase().split(':').map((x) => x.trim());
        const on = onoff !== 'off';
        // Only switch to the map if no other tag already took the user somewhere.
        const tab = done.length ? undefined : 'overview';
        if (layer === 'weather') { handlers.open_view({ tab, weather_layer: on }); done.push(on ? 'Opened the Weather map' : 'Showing the Main map'); }
        if (layer === 'logistics') { handlers.open_view({ tab, logistics_layer: on }); done.push(`Logistics layer ${on ? 'on' : 'off'}`); }
      } else if (name === 'metric' && METRICS[arg.toLowerCase()]) {
        handlers.open_view({ tab: 'overview', metric: arg.toLowerCase() });
        done.push(`Map shows ${METRICS[arg.toLowerCase()].label.toLowerCase()}`);
      } else if (name === 'region') {
        const r = arg.toLowerCase() === 'all' ? 'all' : REGIONS.find((x) => x.toLowerCase() === arg.toLowerCase());
        if (r) { handlers.open_view({ region: r }); done.push(r === 'all' ? 'Showing all regions' : `Focused on ${r}`); }
      }
    } catch { /* ignore a bad tag */ }
  });
  return done;
}

