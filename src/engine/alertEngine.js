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
        };
        this.active.set(key, alert);
        raised.push(alert);
      });
    });
    this.evaluateWeather(sim, i, time, raised);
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
