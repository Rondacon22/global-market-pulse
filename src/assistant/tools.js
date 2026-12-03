/**
 * Browser-side implementations of the assistant's tools (definitions: toolDefs.js).
 * Each returns compact JSON for Claude, and may navigate the app as a side effect.
 */
import { COUNTRIES, COUNTRY_BY_ISO3, REGIONS } from '../data/countries';
import { SECTORS, SECTOR_BY_ID } from '../data/sectors';
import { PLACES, MODE_BY_ID } from '../data/logistics';
import { COMMODITIES, ZONE_BY_ID } from '../data/weather';
import { METRICS, aggregate, isoListFor, pctChange, diff, sentimentScore } from '../engine/metrics';
import { assessImpact, eventLabel, eventStatus, eventConfidence } from '../engine/weather';
import { countryDemographics, demographicInsights } from '../engine/demographics';
import { planRoutes, fmtHours } from '../engine/routing';
import { tickDate } from '../utils/format';

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

const ALIASES = { uk: 'GBR', britain: 'GBR', england: 'GBR', usa: 'USA', us: 'USA', america: 'USA', uae: 'ARE', emirates: 'ARE', turkey: 'TUR', korea: 'KOR', 'south korea': 'KOR', russia: 'RUS', holland: 'NLD', 'saudi': 'SAU' };
export function resolveCountry(q) {
  if (!q) return null;
  const s = String(q).trim().toLowerCase();
  if (COUNTRY_BY_ISO3[s.toUpperCase()]) return COUNTRY_BY_ISO3[s.toUpperCase()];
  if (ALIASES[s]) return COUNTRY_BY_ISO3[ALIASES[s]];
  return COUNTRIES.find((c) => c.name.toLowerCase() === s) || COUNTRIES.find((c) => c.name.toLowerCase().includes(s) || s.includes(c.name.toLowerCase())) || null;
}

const PLACE_ALIASES = { dubai: 'dxb', 'jebel ali': 'dxb', mumbai: 'bom', bombay: 'bom', 'new york': 'nyc', 'los angeles': 'lax', 'long beach': 'lax', 'ho chi minh': 'sgn', saigon: 'sgn', bangkok: 'bkk', jakarta: 'jkt', 'kuala lumpur': 'pkg', delhi: 'del', 'new delhi': 'del', 'hong kong': 'hkg', tokyo: 'tyo', yokohama: 'tyo' };
export function resolvePlace(q) {
  if (!q) return null;
  const s = String(q).trim().toLowerCase();
  if (PLACE_ALIASES[s]) return PLACES.find((p) => p.id === PLACE_ALIASES[s]);
  return PLACES.find((p) => p.id === s) || PLACES.find((p) => p.name.toLowerCase() === s)
    || PLACES.find((p) => !p.choke && p.name.toLowerCase().startsWith(s)) || PLACES.find((p) => !p.choke && p.name.toLowerCase().includes(s)) || null;
}

const alertSummary = (a) => ({
  severity: a.severity, category: a.category, place: a.location, what: a.metric, change: a.unit === '' ? r2(a.change) : r1(a.change), unit: a.unit,
  window: a.window, why: a.message, minutes_ago: Math.max(0, Math.round((Date.now() - a.time) / 60000)),
});

function weatherSummary(ev, T, nowTick) {
  const imp = assessImpact(ev);
  return {
    id: ev.id, event: eventLabel(ev), place: ZONE_BY_ID[ev.zone].name, country: COUNTRY_BY_ISO3[ev.iso3]?.name || ev.iso3,
    status: eventStatus(ev, T), starts: tickDate(ev.tStart, nowTick), ends: tickDate(ev.tEnd, nowTick),
    confidence_pct: Math.round(eventConfidence(ev, T) * 100), impact: imp.score,
    effects: imp.items.slice(0, 5).map((i) => `${i.label} ${i.dir > 0 ? '↑' : '↓'} ${i.pct[0]}–${i.pct[1]}${i.kind === 'price' ? ' pp' : '%'}`),
  };
}

const routeSummary = (r) => ({
  role: r.role, via: r.via?.name || 'direct', time: fmtHours(r.hours), hours: Math.round(r.hours), distance_km: Math.round(r.dist), cost_usd_per_40ft: Math.round(r.cost),
  delay_risk_pct: Math.round(r.risk * 100), extra_delay: r.delayHours >= 1 ? fmtHours(r.delayHours) : null,
  reasons: r.reasons.map((c) => `${c.label}: ${c.reason}`), checkpoints: r.checkpoints.map((n) => n.name),
});

/** Build tool handlers bound to the latest store value (read through a ref). */
export function makeToolHandlers(getCtx) {
  const viewTick = (c) => c.sim.tick - (c.N - 1 - c.cursorIdx);

  return {
    get_app_state: () => {
      const c = getCtx();
      const counts = c.activeAlerts.reduce((m, a) => ({ ...m, [a.severity]: (m[a.severity] || 0) + 1 }), {});
      return {
        tab: c.tab,
        map: { metric: METRICS[c.metric].label, sector: c.sector, region: c.region, range: c.range.label, weather_layer: c.mapView !== 'main', map_view: c.mapView, logistics_layer: c.avoidOn, live: c.isLive, replay_date: c.isLive ? null : tickDate(viewTick(c), c.sim.tick) },
        filters: { weather_type: c.weatherType, transport_mode: c.transportMode, route_risk_level: c.riskLevel },
        selection: c.selection,
        market_status: c.syncStatus === 'synced' ? 'live, shared with the alert server' : c.syncStatus === 'scenario' ? 'scenario (changed with the Scenario lab on this device)' : 'simulated on this device',
        active_alerts: counts,
        phone_alerts: c.notifyPrefs.enabled ? (c.pushState === 'active' ? 'on, also when the app is closed' : 'on while the app is open') : 'off',
        watchlist: c.watchlist,
        saved_routes: c.savedRoutes.map((r) => `${r.from}→${r.to} (${r.mode})`),
        route_planner: c.plannerQuery,
      };
    },

    get_market_overview: ({ region = 'all' } = {}) => {
      const c = getCtx();
      const { sim, cursorIdx: i, windowStart: ws } = c;
      const isos = isoListFor(region);
      const ret = (iso) => pctChange(sim.countries[iso].hist.stock, i, i - ws);
      const ranked = isos.map((iso) => ({ country: COUNTRY_BY_ISO3[iso].name, stock_return_pct: r1(ret(iso)), growth_pct: r1(sim.countries[iso].hist.growth[i]) })).sort((a, b) => b.stock_return_pct - a.stock_return_pct);
      const regions = REGIONS.map((r) => ({ region: r, stock_return_pct: r1(aggregate(sim, isoListFor(r), ret)) })).sort((a, b) => b.stock_return_pct - a.stock_return_pct);
      return {
        scope: region === 'all' ? 'world' : region,
        window: c.range.label,
        sentiment_0_100: Math.round(sentimentScore(sim, i, isos)),
        regions_best_to_worst: region === 'all' ? regions : undefined,
        top_countries: ranked.slice(0, 5),
        bottom_countries: ranked.slice(-5).reverse(),
        sectors: SECTORS.map((s) => {
          const now = aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[s.id][i]);
          const then = aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[s.id][ws]);
          return { sector: s.name, growth_pct: r1(now), change_pp: r2(now - then) };
        }).sort((a, b) => b.growth_pct - a.growth_pct),
      };
    },

    get_country: ({ country }) => {
      const c = getCtx();
      const meta = resolveCountry(country);
      if (!meta) return { error: `No tracked country matches "${country}". Tracked: ${COUNTRIES.map((x) => x.name).join(', ')}.` };
      const { sim, cursorIdx: i, windowStart: ws } = c;
      const x = sim.countries[meta.iso3];
      const T = viewTick(c);
      const d = countryDemographics(meta.iso3);
      return {
        country: meta.name, region: meta.region, currency: meta.currency, stock_index: meta.stockIndex, window: c.range.label,
        growth_pct: r1(x.hist.growth[i]), growth_change_30d_pp: r2(diff(x.hist.growth, i, 30)),
        inflation_pct: r1(x.hist.inflation[i]), inflation_change_30d_pp: r2(diff(x.hist.inflation, i, 30)),
        consumer_spending_yoy_pct: r1(x.hist.spending[i]),
        stock_index_window_return_pct: r1(pctChange(x.hist.stock, i, i - ws)), stock_index_5d_pct: r1(pctChange(x.hist.stock, i, 5)),
        currency_vs_usd_7d_pct: r2(pctChange(x.hist.fx, i, 7)),
        consumer_confidence: Math.round(x.hist.confidence[i]), supply_chain_stress: Math.round(x.hist.supply[i]),
        sectors_by_growth: SECTORS.map((s) => ({ sector: s.name, growth_pct: r1(x.sectorHist[s.id][i]) })).sort((a, b) => b.growth_pct - a.growth_pct),
        active_alerts: c.activeAlerts.filter((a) => a.iso3 === meta.iso3).map(alertSummary),
        weather_risks: sim.weatherLog.filter((e) => e.iso3 === meta.iso3 && ['forecast', 'active'].includes(eventStatus(e, T))).map((e) => weatherSummary(e, T, sim.tick)),
        demographics: { population_m: meta.populationM, median_age: meta.medianAge, urban_pct: d.urban, internet_pct: d.internet, gdp_per_capita_usd: meta.gdpPerCapita },
        watched: c.watchlist.countries.includes(meta.iso3),
      };
    },

    get_alerts: ({ category = 'all', severity = 'all', limit = 8 } = {}) => {
      const c = getCtx();
      const rank = { watch: 1, warning: 2, critical: 3 };
      const min = severity === 'all' ? 0 : rank[severity];
      const list = c.alerts.filter((a) => (category === 'all' || a.category === category) && rank[a.severity] >= min).slice(0, Math.min(20, limit));
      return { count_shown: list.length, active_now: c.activeAlerts.length, alerts: list.map(alertSummary) };
    },

    get_weather: ({ type = 'all', region = 'all', country } = {}) => {
      const c = getCtx();
      const T = viewTick(c);
      const meta = country ? resolveCountry(country) : null;
      const rank = { Low: 0, Medium: 1, High: 2, Severe: 3 };
      const list = c.sim.weatherLog
        .filter((e) => ['forecast', 'active'].includes(eventStatus(e, T)))
        .filter((e) => (type === 'all' || e.type === type) && (region === 'all' || COUNTRY_BY_ISO3[e.iso3]?.region === region) && (!meta || e.iso3 === meta.iso3))
        .sort((a, b) => rank[assessImpact(b).score] - rank[assessImpact(a).score])
        .slice(0, 10);
      return { events: list.map((e) => weatherSummary(e, T, c.sim.tick)), note: list.length ? undefined : 'No forecast or active events match.' };
    },

    get_commodities: () => {
      const c = getCtx();
      const T = viewTick(c);
      const i = c.cursorIdx;
      return {
        commodities: COMMODITIES.map((m) => {
          const h = c.sim.commodities[m.id].hist;
          let pressure = 0;
          c.sim.weatherLog.forEach((e) => {
            if (!['forecast', 'active'].includes(eventStatus(e, T))) return;
            assessImpact(e).items.forEach((it) => { if (it.kind === 'commodity' && it.id === m.id) pressure += it.dir * it.mid; });
          });
          return { name: m.name, price: r2(h[i]), unit: m.unit, change_7d_pct: r1(pctChange(h, i, 7)), change_30d_pct: r1(pctChange(h, i, 30)), weather_pressure_pct: r1(pressure) };
        }),
      };
    },

    get_demographics: ({ country }) => {
      const meta = resolveCountry(country);
      if (!meta) return { error: `No tracked country matches "${country}".` };
      const d = countryDemographics(meta.iso3);
      const regionIsos = isoListFor(meta.region);
      return {
        country: meta.name, population_m: meta.populationM, median_age: meta.medianAge, urban_pct: d.urban, female_pct: d.female,
        internet_pct: d.internet, smartphone_pct: d.smartphone,
        age_groups_pct: Object.fromEntries(d.ageGroups.map((g) => [g.label, r1(g.share)])),
        income_brackets_pct: Object.fromEntries(d.income.map((b) => [b.label, r1(b.share)])),
        education_pct: Object.fromEntries(d.education.map((e) => [e.label, r1(e.share)])),
        regional_insights: demographicInsights(regionIsos, meta.region).map((x) => x.text),
        note: 'Breakdowns are modelled from headline indicators.',
      };
    },

    plan_route: ({ from, to, mode, show = true }) => {
      const c = getCtx();
      const a = resolvePlace(from);
      const b = resolvePlace(to);
      if (!a || !b) {
        const missing = !a ? from : to;
        return { error: `"${missing}" isn't in the route network. Places include: ${PLACES.filter((p) => !p.choke).map((p) => p.name).join(', ')}.` };
      }
      if (a.id === b.id) return { error: 'Origin and destination are the same place.' };
      const q = { from: a.id, to: b.id, mode };
      if (show) { c.setPlannerQuery(q); c.setTab('routes'); }
      const plan = planRoutes(c.sim, q);
      if (!plan?.routes.length) {
        return { from: a.name, to: b.name, mode: MODE_BY_ID[mode].label, result: 'No open route by this mode right now.', avoid: plan?.avoid.map(routeSummary) || [] };
      }
      return {
        from: a.name, to: b.name, mode: MODE_BY_ID[mode].label, route_query: `${a.id}>${b.id}:${mode}`, shown_to_user: show,
        recommended: routeSummary(plan.routes[0]),
        alternatives: plan.routes.slice(1).map(routeSummary),
        avoid: plan.avoid.map(routeSummary),
        note: 'Simulated network and conditions; cost is per 40-ft container (20 t by air).',
      };
    },

    open_view: (input) => {
      const c = getCtx();
      const done = [];
      if (input.metric) { c.setMetric(input.metric); done.push(`map metric: ${METRICS[input.metric].label}`); }
      if (input.sector) { c.setSector(input.sector); done.push(`sector: ${input.sector === 'all' ? 'all' : SECTOR_BY_ID[input.sector].name}`); }
      if (input.region) { c.setRegion(input.region); done.push(`region: ${input.region}`); }
      if (input.range) { c.setRange(input.range); done.push(`time range: ${input.range}`); }
      if (input.weather_layer != null) { c.setMapView((v) => (input.weather_layer ? (v === 'split' ? v : 'weather') : 'main')); done.push(input.weather_layer ? 'showing the Weather map' : 'showing the Main map'); }
      if (input.logistics_layer != null) { c.setAvoidOn(input.logistics_layer); done.push(`logistics layer ${input.logistics_layer ? 'on' : 'off'}`); }
      if (input.weather_type) { c.setWeatherType(input.weather_type); done.push(`weather type: ${input.weather_type}`); }
      if (input.country) {
        const meta = resolveCountry(input.country);
        if (!meta) return { error: `No tracked country matches "${input.country}".` };
        c.setTab('overview');
        c.select({ type: 'country', id: meta.iso3 });
        done.push(`opened ${meta.name} on the map`);
      } else if (input.tab) {
        c.setTab(input.tab);
        done.push(`opened the ${input.tab === 'overview' ? 'Live map' : input.tab} tab`);
      }
      return { done: done.length ? done : ['nothing changed'] };
    },
  };
}

/** Short label shown in the chat while a tool runs. */
export function toolLabel(name, input = {}) {
  switch (name) {
    case 'get_app_state': return 'Checking what’s on screen';
    case 'get_market_overview': return `Reading the ${input.region && input.region !== 'all' ? input.region : 'global'} market`;
    case 'get_country': return `Looking up ${input.country || 'the country'}`;
    case 'get_alerts': return 'Reading recent alerts';
    case 'get_weather': return 'Checking weather events';
    case 'get_commodities': return 'Reading commodity prices';
    case 'get_demographics': return `Looking up demographics for ${input.country || 'the country'}`;
    case 'plan_route': return `Planning ${input.from || ''} → ${input.to || ''}${input.mode ? ` by ${input.mode}` : ''}`;
    case 'open_view': return 'Opening the view';
    default: return name;
  }
}
