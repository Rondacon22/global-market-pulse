import { useMemo, useState } from 'react';
import { GitCompare, X, Plus } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMarket } from '../store/MarketContext';
import { COUNTRIES, COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { SECTORS } from '../data/sectors';
import { pctChange, diff } from '../engine/metrics';
import { countryDemographics } from '../engine/demographics';
import { dayLabel, fmtPop, fmtUsd } from '../utils/format';
import { Card, ChartTooltip, Delta, Segmented } from './ui';

const SERIES = [
  { id: 'stock', label: 'Stock index (rebased = 100)', short: 'Stocks', get: (c, i, ws) => (c.hist.stock[i] / c.hist.stock[ws]) * 100, fmt: (v) => v.toFixed(1) },
  { id: 'growth', label: 'Market growth %', short: 'Growth', get: (c, i) => c.hist.growth[i], fmt: (v) => `${v.toFixed(2)}%` },
  { id: 'inflation', label: 'Inflation %', short: 'Inflation', get: (c, i) => c.hist.inflation[i], fmt: (v) => `${v.toFixed(2)}%` },
  { id: 'spending', label: 'Consumer spending % YoY', short: 'Spending', get: (c, i) => c.hist.spending[i], fmt: (v) => `${v.toFixed(2)}%` },
  { id: 'confidence', label: 'Consumer confidence (0–100)', short: 'Confidence', get: (c, i) => c.hist.confidence[i], fmt: (v) => v.toFixed(1) },
  { id: 'fx', label: 'Currency vs USD (rebased = 100)', short: 'FX', get: (c, i, ws) => (c.hist.fx[i] / c.hist.fx[ws]) * 100, fmt: (v) => v.toFixed(1) },
];

export default function ComparisonTool() {
  const { sim, cursorIdx, windowStart, range, chart, version, selection, N } = useMarket();
  const initial = selection?.type === 'country' && !['USA', 'IND'].includes(selection.id) ? ['USA', 'IND', selection.id] : ['USA', 'IND', 'PAK'];
  // Each pick keeps a fixed colour slot so removing one never repaints the others.
  const [picks, setPicks] = useState(() => initial.map((iso, slot) => ({ iso, slot })));
  const [seriesId, setSeriesId] = useState('stock');
  const [adding, setAdding] = useState('');
  const def = SERIES.find((s) => s.id === seriesId);

  const add = (iso) => {
    if (!iso || picks.length >= 4 || picks.some((p) => p.iso === iso)) return;
    const used = new Set(picks.map((p) => p.slot));
    const slot = [0, 1, 2, 3].find((s) => !used.has(s));
    setPicks([...picks, { iso, slot }]);
    setAdding('');
  };

  const step = Math.max(1, Math.floor((cursorIdx - windowStart) / 80));
  const lineData = useMemo(() => {
    const rows = [];
    for (let i = windowStart; i <= cursorIdx; i += step) {
      const row = { label: dayLabel(i, N) };
      picks.forEach((p) => { row[p.iso] = def.get(sim.countries[p.iso], i, windowStart); });
      rows.push(row);
    }
    return rows;
  }, [sim, picks, def, windowStart, cursorIdx, step, version, N]); // eslint-disable-line react-hooks/exhaustive-deps

  const sectorData = useMemo(() => SECTORS.map((s) => {
    const row = { name: s.short };
    picks.forEach((p) => { row[p.iso] = sim.countries[p.iso].sectorHist[s.id][cursorIdx]; });
    return row;
  }), [sim, picks, cursorIdx, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const table = picks.map((p) => {
    const c = sim.countries[p.iso];
    const d = countryDemographics(p.iso);
    return {
      ...p,
      meta: COUNTRY_BY_ISO3[p.iso],
      growth: c.hist.growth[cursorIdx],
      inflation: c.hist.inflation[cursorIdx],
      spending: c.hist.spending[cursorIdx],
      stockRet: pctChange(c.hist.stock, cursorIdx, cursorIdx - windowStart),
      fx7: pctChange(c.hist.fx, cursorIdx, 7),
      conf: c.hist.confidence[cursorIdx],
      confCh: diff(c.hist.confidence, cursorIdx, 14),
      youth: d.ageGroups.find((g) => g.id === '18-34').share,
      internet: d.internet,
    };
  });
  const color = (slot) => chart.series[slot];

  const rowsDef = [
    ['Market growth', (r) => `${r.growth.toFixed(1)}%`],
    ['Inflation', (r) => `${r.inflation.toFixed(1)}%`],
    ['Consumer spending (YoY)', (r) => `${r.spending.toFixed(1)}%`],
    [`Stock index (${range.label})`, (r) => <Delta value={r.stockRet} />],
    ['Currency 7d', (r) => <Delta value={r.fx7} digits={2} />],
    ['Consumer confidence', (r) => <span>{r.conf.toFixed(0)} <Delta value={r.confCh} unit="" className="text-[11px]" /></span>],
    ['Population', (r) => fmtPop(r.meta.populationM)],
    ['GDP per capita', (r) => fmtUsd(r.meta.gdpPerCapita)],
    ['Median age', (r) => r.meta.medianAge.toFixed(1)],
    ['Youth 18–34', (r) => `${r.youth.toFixed(0)}%`],
    ['Internet', (r) => `${r.internet.toFixed(0)}%`],
  ];

  return (
    <div className="space-y-4">
      <Card title="Country vs country" subtitle="Pick 2–4 countries to compare side by side" icon={GitCompare} bodyClass="p-4">
        <div className="flex flex-wrap items-center gap-2">
          {picks.map((p) => (
            <span key={p.iso} className="inline-flex items-center gap-2 rounded-lg border border-line bg-raised py-1.5 pl-2.5 pr-1.5 text-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color(p.slot) }} />
              {flagEmoji(COUNTRY_BY_ISO3[p.iso].iso2)} {COUNTRY_BY_ISO3[p.iso].name}
              <button type="button" disabled={picks.length <= 2} onClick={() => setPicks(picks.filter((x) => x.iso !== p.iso))} className="rounded p-0.5 text-faint hover:text-down disabled:opacity-30" aria-label={`Remove ${COUNTRY_BY_ISO3[p.iso].name}`}>
                <X size={13} />
              </button>
            </span>
          ))}
          {picks.length < 4 && (
            <label className="inline-flex items-center gap-1.5">
              <Plus size={14} className="text-accent" />
              <select className="input w-48 py-1.5" value={adding} onChange={(e) => add(e.target.value)} aria-label="Add country">
                <option value="">Add country…</option>
                {COUNTRIES.filter((c) => !picks.some((p) => p.iso === c.iso3)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                  <option key={c.iso3} value={c.iso3}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </Card>

      <Card
        title={def.label}
        subtitle={`${range.label} window`}
        icon={GitCompare}
        exportName={`compare-${seriesId}`}
        exportRows={() => lineData}
        actions={<Segmented options={SERIES.map((s) => ({ id: s.id, label: s.short }))} value={seriesId} onChange={setSeriesId} className="hidden md:inline-flex" />}
      >
        <div className="mb-2 md:hidden" data-no-export="true">
          <select className="input py-1.5" value={seriesId} onChange={(e) => setSeriesId(e.target.value)} aria-label="Series">
            {SERIES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData} margin={{ top: 8, right: 12, bottom: 0, left: -6 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} minTickGap={32} />
              <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} width={44} domain={['auto', 'auto']} />
              {(seriesId === 'stock' || seriesId === 'fx') && <ReferenceLine y={100} stroke={chart.axis} strokeDasharray="4 4" />}
              <Tooltip content={<ChartTooltip formatter={(v) => def.fmt(v)} />} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{COUNTRY_BY_ISO3[v]?.name || v}</span>} />
              {picks.map((p) => (
                <Line key={p.iso} type="monotone" dataKey={p.iso} name={p.iso} stroke={color(p.slot)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: chart.surface }} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Key metrics" subtitle="As of the selected time position" icon={GitCompare} bodyClass="p-0" exportName="compare-table"
          exportRows={() => table.map((r) => ({ country: r.meta.name, growth: r.growth, inflation: r.inflation, spending: r.spending, stock_return: r.stockRet, fx_7d: r.fx7, confidence: r.conf, population_m: r.meta.populationM, gdp_pc: r.meta.gdpPerCapita, median_age: r.meta.medianAge, youth_share: r.youth, internet: r.internet }))}
        >
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-4 py-2 font-medium">Metric</th>
                  {table.map((r) => (
                    <th key={r.iso} className="px-3 py-2 text-right font-semibold text-fg">
                      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: color(r.slot) }} />{r.meta.iso3}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsDef.map(([label, fn]) => (
                  <tr key={label} className="border-t border-line/50">
                    <td className="px-4 py-2 text-muted">{label}</td>
                    {table.map((r) => <td key={r.iso} className="num px-3 py-2 text-right text-fg">{fn(r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Sector growth comparison" subtitle="Growth % by sector" icon={GitCompare} exportName="compare-sectors" exportRows={() => sectorData}>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barGap={2} barCategoryGap="22%">
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: chart.muted, fontSize: 10 }} tickLine={false} axisLine={{ stroke: chart.axis }} interval={0} />
                <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} width={40} tickFormatter={(v) => `${v}%`} />
                <ReferenceLine y={0} stroke={chart.axis} />
                <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip formatter={(v) => `${v.toFixed(1)}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{COUNTRY_BY_ISO3[v]?.name || v}</span>} />
                {picks.map((p) => <Bar key={p.iso} dataKey={p.iso} name={p.iso} fill={color(p.slot)} radius={[3, 3, 0, 0]} isAnimationActive={false} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
