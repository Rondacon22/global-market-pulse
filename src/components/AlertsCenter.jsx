import { TIPS, EMPTY } from '../onboarding/content';
import { useMemo, useState } from 'react';
import { BellPlus, History, Trash2, Power, ShieldAlert, Search } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRIES, COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { SECTORS } from '../data/sectors';
import { ALERT_RULES, CUSTOM_METRICS, CUSTOM_METRIC_BY_ID, SEVERITY, fmtChange } from '../engine/alertEngine';
import { Card, Empty, SeverityBadge } from './ui';
import AlertPanel, { alertFlag, CategoryBadge } from './AlertPanel';
import PhoneAlerts from './PhoneAlerts';

function CustomAlertForm() {
  const { addRule, sim, N } = useMarket();
  const [iso3, setIso3] = useState('PAK');
  const [metric, setMetric] = useState('sector:retail');
  const [op, setOp] = useState('below');
  const [threshold, setThreshold] = useState(2);
  const [severity, setSeverity] = useState('warning');
  const [done, setDone] = useState('');

  const m = CUSTOM_METRIC_BY_ID[metric];
  const current = iso3 !== 'ANY' ? m.get(sim.countries[iso3], N - 1) : null;
  const name = `${iso3 === 'ANY' ? 'Any country' : `${COUNTRY_BY_ISO3[iso3].name}'s`} ${m.label.replace(/ \(.*\)$/, '').toLowerCase()} ${op === 'below' ? 'falls below' : 'rises above'} ${threshold}${/\(%\)/.test(m.label) ? '%' : ''}`;

  return (
    <Card title="Create custom alert" subtitle="Get notified when your condition is met" icon={BellPlus} info={TIPS.customAlert}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          addRule({ name, iso3, metric, op, threshold: Number(threshold), severity });
          setDone(name);
          setTimeout(() => setDone(''), 3500);
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Country</span>
            <select className="input" value={iso3} onChange={(e) => setIso3(e.target.value)}>
              <option value="ANY">Any country</option>
              {COUNTRIES.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                <option key={c.iso3} value={c.iso3}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Metric / sector</span>
            <select className="input" value={metric} onChange={(e) => setMetric(e.target.value)}>
              <optgroup label="Macro & markets">
                {CUSTOM_METRICS.filter((x) => !x.id.startsWith('sector:')).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </optgroup>
              <optgroup label="Sectors">
                {SECTORS.map((s) => <option key={s.id} value={`sector:${s.id}`}>{s.name} sector growth (%)</option>)}
              </optgroup>
            </select>
          </label>
          <label className="block">
            <span className="label">Condition</span>
            <div className="flex gap-2">
              <select className="input w-36" value={op} onChange={(e) => setOp(e.target.value)}>
                <option value="below">falls below</option>
                <option value="above">rises above</option>
              </select>
              <input className="input num" type="number" step="0.1" value={threshold} onChange={(e) => setThreshold(e.target.value)} aria-label="Threshold" />
            </div>
          </label>
          <label className="block">
            <span className="label">Severity</span>
            <div className="flex gap-1.5">
              {Object.values(SEVERITY).map((s) => (
                <button key={s.id} type="button" onClick={() => setSeverity(s.id)} className={`chip flex-1 justify-center py-2 ${severity === s.id ? 'chip-on' : ''}`}>
                  {s.emoji} {s.label}
                </button>
              ))}
            </div>
          </label>
        </div>
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-muted">“<span className="text-fg">Notify me if {name}</span>”</span>
          {current != null && <span className="num shrink-0 text-xs text-faint">Now: <b className="text-fg">{current.toFixed(2)}</b></span>}
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className="btn btn-primary"><BellPlus size={14} /> Create alert</button>
          {done && <span className="text-xs text-up animate-fadeUp">✓ Alert created</span>}
        </div>
      </form>
    </Card>
  );
}

function RulesList() {
  const { rules, removeRule, toggleRule, sim, N } = useMarket();
  return (
    <Card title="Your alert rules" subtitle={`${rules.filter((r) => r.enabled).length} active`} icon={ShieldAlert}>
      {rules.length === 0 && <Empty>{EMPTY.customRules}</Empty>}
      <ul className="space-y-2">
        {rules.map((r) => {
          const m = CUSTOM_METRIC_BY_ID[r.metric];
          const cur = r.iso3 !== 'ANY' && m ? m.get(sim.countries[r.iso3], N - 1) : null;
          const hit = cur != null && (r.op === 'below' ? cur < r.threshold : cur > r.threshold);
          return (
            <li key={r.id} className={`flex items-center gap-3 rounded-lg border border-line bg-raised/60 p-2.5 ${r.enabled ? '' : 'opacity-50'}`}>
              <SeverityBadge severity={r.severity} compact />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-fg">{r.name}</div>
                <div className="text-xs text-muted">
                  {cur != null ? <>Current <b className="num text-fg">{cur.toFixed(2)}</b> · {hit ? <span className="text-down">condition met</span> : <span className="text-up">not triggered</span>}</> : 'Watching all tracked countries'}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => toggleRule(r.id)} title={r.enabled ? 'Disable' : 'Enable'} aria-label="Toggle rule"><Power size={14} className={r.enabled ? 'text-up' : ''} /></button>
              <button type="button" className="icon-btn hover:text-down" onClick={() => removeRule(r.id)} title="Delete" aria-label="Delete rule"><Trash2 size={14} /></button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function HistoryLog() {
  const { alerts, clearAlerts, openAlert } = useMarket();
  const [q, setQ] = useState('');
  const [sev, setSev] = useState('all');
  const [cat, setCat] = useState('all');
  const rows = useMemo(() => alerts.filter((a) => (sev === 'all' || a.severity === sev) && (cat === 'all' || a.category === cat) && (!q || `${a.location} ${a.metric}`.toLowerCase().includes(q.toLowerCase()))), [alerts, q, sev, cat]);
  return (
    <Card
      title="Alert history log"
      subtitle={`${alerts.length} alerts this session`}
      icon={History}
      exportName="alert-history"
      exportRows={() => rows.map((a) => ({ time: new Date(a.time).toISOString(), severity: a.severity, location: a.location, iso3: a.iso3, metric: a.metric, change: a.change, unit: a.unit, window: a.window, custom: a.custom, why: a.message }))}
      actions={<button type="button" className="chip" onClick={clearAlerts} data-no-export="true">Clear</button>}
      bodyClass="p-0"
    >
      <div className="flex flex-wrap gap-2 border-b border-line/70 px-4 py-2" data-no-export="true">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input py-1.5 pl-8 text-xs" placeholder="Filter by location or metric" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto py-1.5 text-xs" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter">
          <option value="all">All categories</option>
          <option value="market">Market</option>
          <option value="weather">Weather impact</option>
          <option value="route">Route disruption</option>
          <option value="custom">Custom rules</option>
        </select>
        <select className="input w-auto py-1.5 text-xs" value={sev} onChange={(e) => setSev(e.target.value)} aria-label="Severity filter">
          <option value="all">All severities</option>
          {Object.values(SEVERITY).map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.label}</option>)}
        </select>
      </div>
      <div className="max-h-[420px] overflow-auto scroll-thin" tabIndex={0} role="region" aria-label="Alert history">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="sticky top-0 bg-panel text-[10px] uppercase tracking-wider text-faint">
            <tr>
              <th className="px-4 py-2 font-semibold">Time</th>
              <th className="px-2 py-2 font-semibold">Severity</th>
              <th className="px-2 py-2 font-semibold">Location</th>
              <th className="px-2 py-2 font-semibold">Metric</th>
              <th className="px-2 py-2 text-right font-semibold">Change</th>
              <th className="px-4 py-2 font-semibold">Why it matters</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="cursor-pointer border-t border-line/50 hover:bg-raised" onClick={() => openAlert(a)}>
                <td className="num whitespace-nowrap px-4 py-2 text-muted">{new Date(a.time).toLocaleTimeString()}</td>
                <td className="px-2 py-2"><SeverityBadge severity={a.severity} /></td>
                <td className="whitespace-nowrap px-2 py-2 font-medium text-fg">{alertFlag(a)} {a.location}</td>
                <td className="px-2 py-2 text-muted"><div>{a.metric}</div><CategoryBadge a={a} /></td>
                <td className="num whitespace-nowrap px-2 py-2 text-right font-semibold text-fg">{fmtChange(a.change, a.unit)}</td>
                <td className="px-4 py-2 text-muted">{a.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>{EMPTY.alertLog}</Empty>}
      </div>
    </Card>
  );
}

function Thresholds() {
  return (
    <Card title="Built-in risk thresholds" subtitle="Evaluated for every country on each refresh" icon={ShieldAlert} bodyClass="p-0">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-faint">
            <tr><th className="px-4 py-2">Signal</th><th className="px-2 py-2">Window</th><th className="px-2 py-2">🟢 Watch</th><th className="px-2 py-2">🟠 Warning</th><th className="px-4 py-2">🔴 Critical</th></tr>
          </thead>
          <tbody>
            {ALERT_RULES.map((r) => (
              <tr key={r.id} className="border-t border-line/50">
                <td className="px-4 py-2 font-medium text-fg">{r.metric}{r.id === 'stock_surge' ? ' (surge)' : ''}</td>
                <td className="px-2 py-2 text-muted">{r.window}</td>
                {['watch', 'warning', 'critical'].map((l, i) => (
                  <td key={l} className={`num ${i === 2 ? 'px-4' : 'px-2'} py-2 text-muted`}>{r.levels[l] != null ? fmtChange(r.levels[l], r.unit) : '—'}</td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line/50">
              <td className="px-4 py-2 font-medium text-fg">Route disruption (severity)</td>
              <td className="px-2 py-2 text-muted">now</td>
              <td className="px-2 py-2 text-muted">0.45</td>
              <td className="px-2 py-2 text-muted">0.5</td>
              <td className="px-4 py-2 text-muted">0.75</td>
            </tr>
            <tr className="border-t border-line/50">
              <td className="px-4 py-2 font-medium text-fg">Weather event impact</td>
              <td className="px-2 py-2 text-muted">forecast</td>
              <td className="px-2 py-2 text-muted">Medium</td>
              <td className="px-2 py-2 text-muted">High</td>
              <td className="px-4 py-2 text-muted">Severe</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function AlertsCenter() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <CustomAlertForm />
        <HistoryLog />
        <Thresholds />
      </div>
      <div className="space-y-4">
        <PhoneAlerts />
        <RulesList />
        <AlertPanel className="h-[640px]" />
      </div>
    </div>
  );
}
