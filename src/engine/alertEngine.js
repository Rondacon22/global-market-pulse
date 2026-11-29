/**
 * Smart alert engine: evaluates threshold rules on every tick, tracks which
 * alerts are active, emits new / escalated alerts, and evaluates user rules.
 */
import { COUNTRY_BY_ISO3 } from '../data/countries';
import { SECTORS, SECTOR_BY_ID } from '../data/sectors';
import { pctChange, diff } from './metrics';
import { hashString } from './rng';
import { ZONE_BY_ID } from '../data/weather';
import { assessImpact, eventStatus, hoursUntil, eventLabel, expectPhrase, eventConfidence } from './weather';
import { NODE_BY_ID, MODE_BY_ID, DISRUPTION_TYPES } from '../data/logistics';
import { levelOf } from './disruptions';
import { bestRoute, reevaluate, fmtHours, routeName } from './routing';
import { flagEmoji, COUNTRY_BY_ISO3 as COUNTRIES } from '../data/countries';

/** Alert categories shown with their own badge and icon in the app. */
export const ALERT_CATEGORIES = {
  market: { id: 'market', label: 'Market' },
  custom: { id: 'custom', label: 'Custom rule' },
  weather: { id: 'weather', label: 'Weather impact' },
  route: { id: 'route', label: 'Route disruption' },
};

const flagFor = (iso2) => (iso2 ? flagEmoji(iso2) : '🌐');
const DISRUPTION_HOURS = {
  congestion: (s) => 12 + 84 * s, strike: (s) => 24 + 96 * s, closure: (s) => 10 + 30 * s, border: (s) => 12 + 60 * s, conflict: (s) => 30 + 70 * s,
};

export const SEVERITY = {
  watch: { id: 'watch', label: 'Watch', emoji: '🟢', rank: 1 },
  warning: { id: 'warning', label: 'Warning', emoji: '🟠', rank: 2 },
  critical: { id: 'critical', label: 'Critical', emoji: '🔴', rank: 3 },
};

export const ALERT_RULES = [
  {
    id: 'stock_drop', metric: 'Stock index', window: '5d', unit: '%',
    value: (c, i) => pctChange(c.hist.stock, i, 5),
    levels: { watch: -3, warning: -5, critical: -8 }, dir: -1,
    why: [
      'Sharp equity sell-off erodes the wealth effect and can signal capital flight.',
      'Falling index raises funding costs for listed firms and dents investor confidence.',
      'Broad sell-off may foreshadow tighter credit and slower hiring.',
    ],
  },
  {
    id: 'stock_surge', metric: 'Stock index', window: '5d', unit: '%',
    value: (c, i) => pctChange(c.hist.stock, i, 5),
    levels: { watch: 5 }, dir: 1,
    why: ['Rapid rally — watch for overheating, foreign inflows and valuation risk.'],
  },
  {
    id: 'inflation_spike', metric: 'Inflation', window: '30d', unit: 'pp',
    value: (c, i) => diff(c.hist.inflation, i, 30),
    levels: { watch: 0.9, warning: 1.6, critical: 3 }, dir: 1,
    why: [
      'Rising prices squeeze real incomes and could force a central-bank rate hike.',
      'Inflation jump erodes purchasing power, hitting discretionary retail first.',
    ],
  },
  {
    id: 'fx_deval', metric: 'Currency vs USD', window: '7d', unit: '%',
    value: (c, i) => pctChange(c.hist.fx, i, 7),
    levels: { watch: -2.5, warning: -4.5, critical: -8 }, dir: -1,
    why: [
      'Weaker currency makes imports and dollar debt more expensive.',
      'Devaluation raises imported inflation and pressures FX reserves.',
    ],
  },
  {
    id: 'confidence_drop', metric: 'Consumer confidence', window: '14d', unit: 'pts',
    value: (c, i) => diff(c.hist.confidence, i, 14),
    levels: { watch: -4, warning: -7, critical: -11 }, dir: -1,
    why: [
      'Households are likely to delay big-ticket purchases — a leading signal for retail.',
      'Falling confidence typically precedes weaker consumer spending by 1–2 quarters.',
    ],
  },
  {
    id: 'supply_disruption', metric: 'Supply-chain stress', window: '7d', unit: 'pts',
    value: (c, i) => diff(c.hist.supply, i, 7),
    levels: { watch: 10, warning: 16, critical: 25 }, dir: 1,
    why: [
      'Logistics bottlenecks raise input costs and risk stock-outs for FMCG and retail.',
      'Disruption lengthens lead times — expect margin pressure for importers.',
    ],
  },
  {
    id: 'sentiment_drop', metric: 'News sentiment', window: '7d', unit: '',
    value: (c, i) => diff(c.hist.sentiment, i, 7),
    levels: { watch: -0.25, warning: -0.4, critical: -0.6 }, dir: -1,
    why: [
      'A sudden negative news cycle often leads market moves by days.',
      'Negative coverage is spiking — reputational and political risk rising.',
    ],
  },
];

export const CUSTOM_METRICS = [
  { id: 'growth', label: 'Market growth (%)', get: (c, i) => c.hist.growth[i] },
  { id: 'inflation', label: 'Inflation (%)', get: (c, i) => c.hist.inflation[i] },
  { id: 'spending', label: 'Consumer spending growth (%)', get: (c, i) => c.hist.spending[i] },
  { id: 'stock7', label: 'Stock index 7-day change (%)', get: (c, i) => pctChange(c.hist.stock, i, 7) },
  { id: 'fx7', label: 'Currency 7-day change (%)', get: (c, i) => pctChange(c.hist.fx, i, 7) },
  { id: 'confidence', label: 'Consumer confidence (0–100)', get: (c, i) => c.hist.confidence[i] },
  { id: 'supply', label: 'Supply-chain stress (0–100)', get: (c, i) => c.hist.supply[i] },
  ...SECTORS.map((s) => ({ id: `sector:${s.id}`, label: `${s.name} sector growth (%)`, get: (c, i) => c.sectorHist[s.id][i] })),
];
export const CUSTOM_METRIC_BY_ID = Object.fromEntries(CUSTOM_METRICS.map((m) => [m.id, m]));

function severityFor(rule, v) {
  let sev = null;
  ['watch', 'warning', 'critical'].forEach((lvl) => {
    const t = rule.levels[lvl];
    if (t == null) return;
    if (rule.dir < 0 ? v <= t : v >= t) sev = lvl;
  });
  return sev;
}

export function fmtChange(v, unit) {
  const s = v > 0 ? '+' : '';
  if (unit === '') return `${s}${v.toFixed(2)}`;
  return `${s}${v.toFixed(1)}${unit === '%' ? '%' : ` ${unit}`}`;
}

let seq = 0;
const nextId = () => `al${Date.now().toString(36)}${(seq += 1)}`;

export class AlertEngine {
  constructor() {
    this.active = new Map(); // key -> alert
    this.customState = new Map(); // ruleId:iso3 -> bool
    this.routeState = new Map(); // savedRouteId -> { key, edgeIds, via, delayAlerted, blocked }
  }

  /** Evaluate built-in rules at index i. Returns newly raised alerts. */
  evaluate(sim, i, time = Date.now()) {
    const raised = [];
    Object.values(sim.countries).forEach((c) => {
      ALERT_RULES.forEach((rule) => {
        const key = `${rule.id}:${c.meta.iso3}`;
        const v = rule.value(c, i);
        const sev = severityFor(rule, v);
        const prev = this.active.get(key);
        if (!sev) {
          if (prev) this.active.delete(key);
          return;
        }
        if (prev && SEVERITY[prev.severity].rank >= SEVERITY[sev].rank) {
          prev.change = v; // keep live value fresh
          return;
        }
        const meta = COUNTRY_BY_ISO3[c.meta.iso3];
        const why = rule.why[hashString(key + time) % rule.why.length];
        const alert = {
          id: nextId(),
          key,
          ruleId: rule.id,
          time,
          iso3: meta.iso3,
          location: meta.name,
          metric: rule.metric,
          window: rule.window,
          change: v,
          unit: rule.unit,
          severity: sev,
          escalated: !!prev,
          message: why,
          custom: false,
          category: 'market',
        };
        this.active.set(key, alert);
        raised.push(alert);
      });
    });
    this.evaluateWeather(sim, i, time, raised);
    this.evaluateDisruptions(sim, i, time, raised);
    return raised;
  }

  /** Route disruptions anyone shipping through the area should know about. */
  evaluateDisruptions(sim, i, time, raised) {
    if (!sim.disruptionLog) return;
    const t = sim.tick - (sim.length - 1 - i);
    const live = new Set();
    sim.disruptionLog.forEach((d) => {
      if (d.tAnn > t || d.tEnd < t || d.severity < 0.45) return;
      const key = `dz:${d.id}`;
      live.add(key);
      const severity = levelOf(d.severity);
      const prev = this.active.get(key);
      if (prev && SEVERITY[prev.severity].rank >= SEVERITY[severity].rank) return;
      const h = DISRUPTION_HOURS[d.type](d.severity);
      const soon = t < d.tStart;
      const closed = (d.type === 'closure' && d.severity > 0.6) || (d.type === 'conflict' && d.severity >= 0.75);
      const country = COUNTRIES[d.iso3]?.name || d.iso3;
      const msg = {
        congestion: `Port congestion at ${d.name}: ships are waiting about ${Math.round(h / 24 * 10) / 10} days to berth. Expect delays and surcharges on cargo through this port.`,
        strike: d.nodeId
          ? `Strike at ${d.name} ${soon ? 'starts tomorrow' : 'is under way'}. Expect the port to slow or close, with delays of ${fmtHours(h)}.`
          : `${country} ${d.modes.join(' and ')} strike ${soon ? 'starts tomorrow' : 'is under way'}: freight delays of up to ${fmtHours(h)}.`,
        closure: `${d.name} is ${closed ? 'closed' : 'partly closed'}. Expect detours and allow extra time.`,
        border: `Border delays at ${d.name}: trucks are queuing for about ${fmtHours(h)}.`,
        conflict: `Conflict risk in the ${d.name}: ${closed ? 'ships are rerouting away from the area' : 'ships face naval escorts and war-risk insurance'}. Expect longer transits and higher shipping costs.`,
      }[d.type];
      const alert = {
        id: nextId(), key, ruleId: 'disruption', time,
        iso3: d.iso3 || '', flag: flagFor(d.iso2), location: d.name,
        metric: DISRUPTION_TYPES[d.type].label, window: soon ? 'tomorrow' : 'now',
        change: h, unit: 'hrs', severity, escalated: !!prev, message: msg,
        custom: false, category: 'route', zoneId: d.id,
      };
      this.active.set(key, alert);
      raised.push(alert);
    });
    [...this.active.keys()].forEach((k) => { if (k.startsWith('dz:') && !live.has(k)) this.active.delete(k); });
  }

  /**
   * Live re-routing for saved routes (latest tick only). The first check of a route only
   * records its recommended path; later checks alert when that path slows down and a
   * faster one exists, when delays build up, or when conditions return to normal.
   */
  evaluateRoutes(sim, time, routes = []) {
    const raised = [];
    routes.forEach((r) => {
      if (!NODE_BY_ID[r.from] || !NODE_BY_ID[r.to]) return;
      const best = bestRoute(sim, r, sim.tick);
      const state = this.routeState.get(r.id);
      const remember = (b, extra = {}) => this.routeState.set(r.id, { key: b?.key || null, edgeIds: b ? b.path.map((p) => p.e.id) : null, via: b?.via?.name || null, delayAlerted: 0, blocked: !b, ...extra });
      if (!state) { remember(best); return; }
      const name = `${routeName(r)} (${MODE_BY_ID[r.mode].label.toLowerCase()})`;
      const origin = NODE_BY_ID[r.from];
      const make = (severity, message, change) => raised.push({
        id: nextId(), key: `rt:${r.id}`, ruleId: 'route', time, iso3: origin.iso3, flag: flagFor(origin.iso2),
        location: name, metric: `${MODE_BY_ID[r.mode].icon} Saved route`, window: 'now', change, unit: 'hrs',
        severity, message, custom: false, category: 'route', routeId: r.id,
      });

      if (!best) {
        if (!state.blocked) {
          const prev = state.edgeIds && reevaluate(sim, { ...r, edgeIds: state.edgeIds });
          make('critical', `No open ${r.mode} route for ${name} right now${prev?.reasons[0] ? ` (${prev.reasons[0].reason.replace(/\.$/, '')})` : ''}. Consider another transport mode.`, 0);
          this.routeState.set(r.id, { ...state, blocked: true });
        }
        return;
      }
      if (state.blocked) { make('watch', `${name} is open again. Recommended route: via ${best.via?.name || 'the direct route'}, ${fmtHours(best.hours)}.`, 0); remember(best); return; }

      const prev = state.edgeIds ? reevaluate(sim, { ...r, edgeIds: state.edgeIds }) : null;
      if (best.key !== state.key && prev && (prev.closed || prev.hours - best.hours >= 6)) {
        const save = prev.closed ? null : prev.hours - best.hours;
        const why = prev.reasons[0]?.label?.toLowerCase();
        const msg = prev.closed
          ? `Route via ${state.via || 'your usual path'} is blocked${why ? ` (${why})` : ''}. Switch to the alternate route${best.via ? ` via ${best.via.name}` : ''}: ${fmtHours(best.hours)}.`
          : `Route via ${state.via || 'your usual path'} delayed by ${fmtHours(prev.delayHours)}${why ? ` (${why})` : ''}. Switch to the alternate route${best.via ? ` via ${best.via.name}` : ''} to save ${Math.round(save)} hours.`;
        make(prev.closed || save >= 36 ? 'critical' : save >= 12 ? 'warning' : 'watch', msg, save ?? 0);
        remember(best);
        return;
      }
      if (best.key === state.key) {
        if (best.delayHours >= 12 && best.delayHours >= state.delayAlerted + 12) {
          const why = [...new Set(best.reasons.map((x) => x.label.toLowerCase()))].slice(0, 2).join(', ');
          make(best.delayHours >= 36 ? 'warning' : 'watch', `Delays on ${name}: +${fmtHours(best.delayHours)}${why ? ` (${why})` : ''}. No faster route right now.`, best.delayHours);
          this.routeState.set(r.id, { ...state, delayAlerted: best.delayHours });
        } else if (best.delayHours < 3 && state.delayAlerted >= 12) {
          make('watch', `Conditions on ${name} are back to normal: ${fmtHours(best.hours)} via ${best.via?.name || 'the usual route'}.`, 0);
          this.routeState.set(r.id, { ...state, delayAlerted: 0 });
        }
      }
    });
    return raised;
  }

  /**
   * Weather risks: one alert per forecast/active event whose impact score is Medium or
   * higher (Medium → Watch, High → Warning, Severe → Critical). Raised when announced,
   * re-raised only if it escalates; cleared when the event ends.
   */
  evaluateWeather(sim, i, time, raised) {
    if (!sim.weatherLog) return;
    const t = sim.tick - (sim.length - 1 - i);
    const live = new Set();
    sim.weatherLog.forEach((ev) => {
      const status = eventStatus(ev, t);
      if (status !== 'forecast' && status !== 'active') return;
      const imp = assessImpact(ev);
      if (!imp.severity) return;
      const key = `wx:${ev.id}`;
      live.add(key);
      const prev = this.active.get(key);
      if (prev && SEVERITY[prev.severity].rank >= SEVERITY[imp.severity].rank) return;
      const zone = ZONE_BY_ID[ev.zone];
      const label = eventLabel(ev);
      const top = imp.items[0];
      const hrs = hoursUntil(ev, t);
      const alert = {
        id: nextId(),
        key,
        ruleId: 'weather',
        time,
        iso3: ev.iso3,
        location: zone.name,
        metric: `${label} · ${top.label}`,
        window: status === 'forecast' ? `${hrs} hrs` : 'now',
        change: top.dir * top.mid,
        unit: top.kind === 'price' ? 'pp' : '%',
        severity: imp.severity,
        escalated: !!prev,
        message: status === 'forecast'
          ? `${label} expected near ${zone.name} in ${hrs} hrs (${Math.round(eventConfidence(ev, t) * 100)}% confidence). ${expectPhrase(ev)}`
          : `${label} hitting ${zone.name} now. ${expectPhrase(ev)}`,
        custom: false,
        category: 'weather',
        weather: true,
        eventId: ev.id,
        eventType: ev.type,
      };
      this.active.set(key, alert);
      raised.push(alert);
    });
    [...this.active.keys()].forEach((k) => { if (k.startsWith('wx:') && !live.has(k)) this.active.delete(k); });
  }

  /** Evaluate user-defined rules. Fires once on each false→true transition. */
  evaluateCustom(sim, i, rules, time = Date.now()) {
    const raised = [];
    rules.filter((r) => r.enabled).forEach((rule) => {
      const m = CUSTOM_METRIC_BY_ID[rule.metric];
      if (!m) return;
      const targets = rule.iso3 === 'ANY' ? Object.keys(sim.countries) : [rule.iso3];
      targets.forEach((iso) => {
        const c = sim.countries[iso];
        if (!c) return;
        const v = m.get(c, i);
        const hit = rule.op === 'below' ? v < rule.threshold : v > rule.threshold;
        const k = `${rule.id}:${iso}`;
        const was = this.customState.get(k);
        this.customState.set(k, hit);
        if (hit && !was) {
          const meta = COUNTRY_BY_ISO3[iso];
          raised.push({
            id: nextId(),
            key: k,
            ruleId: rule.id,
            time,
            iso3: iso,
            location: meta.name,
            metric: m.label.replace(/ \(.*\)$/, ''),
            window: 'now',
            change: v,
            unit: /\(%\)/.test(m.label) ? '%' : 'pts',
            severity: rule.severity || 'warning',
            message: `Your rule “${rule.name}” triggered: ${m.label.replace(/ \(.*\)$/, '').toLowerCase()} is ${rule.op} ${rule.threshold}.`,
            custom: true,
            category: 'custom',
          });
        }
      });
    });
    return raised;
  }

  activeAlerts() {
    return [...this.active.values()];
  }
}

export function sectorLabel(id) {
  return SECTOR_BY_ID[id]?.name || id;
}
