import { useMemo, useState } from 'react';
import { Layers, Flame as FlameIcon, Star, LineChart as LineIcon, BarChart3, Trophy, Cpu, Zap, ShoppingBag, ShoppingCart, HeartPulse, Building2, Landmark, Wheat } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMarket } from '../store/MarketContext';
import { SECTORS } from '../data/sectors';
import { REGIONS, COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { METRICS, aggregate, demandIndex, isoListFor, metricValue, formatMetric } from '../engine/metrics';
import { dayLabel } from '../utils/format';
import { Card, ChartTooltip, Delta, Segmented, Sparkline } from './ui';
import { SectorTracker, TrendingNow, sampleIdx, Icons } from './SectorTracker';

export { SectorTracker, TrendingNow };

function regionColor(chart, r) {
  const i = REGIONS.indexOf(r);
  return i < 8 ? chart.series[i] : chart.neutral;
}

export function RegionalTrendChart() {
  const { sim, metric, sector, cursorIdx, windowStart, range, chart, version, N } = useMarket();
  const [picked, setPicked] = useState(['North America', 'Europe', 'East Asia', 'South Asia']);
  const def = METRICS[metric];
  const data = useMemo(() => sampleIdx(windowStart, cursorIdx, 70).map((i) => {
    const row = { i, label: dayLabel(i, N) };
    picked.forEach((r) => {
      row[r] = aggregate(sim, isoListFor(r), (iso) => metricValue(sim, iso, metric, i, { windowStart, sector }));
    });
    return row;
  }), [sim, metric, sector, cursorIdx, windowStart, picked, version, N]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (r) => setPicked((p) => (p.includes(r) ? p.filter((x) => x !== r) : p.length >= 5 ? p : [...p, r]));

  return (
    <Card
      title={`${def.label} by region`}
      subtitle={`GDP-weighted averages · ${range.label} · up to 5 regions`}
      icon={LineIcon}
      exportName={`regional-${metric}`}
      exportRows={() => data.map(({ i, ...rest }) => rest)}
    >
      <div className="mb-3 flex flex-wrap gap-1.5" data-no-export="true">
        {REGIONS.map((r) => (
          <button key={r} type="button" onClick={() => toggle(r)} className={`chip ${picked.includes(r) ? 'chip-on' : ''}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: picked.includes(r) ? regionColor(chart, r) : chart.neutral }} />{r}
          </button>
        ))}
      </div>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} minTickGap={32} />
            <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => (metric === 'demand' ? v.toFixed(0) : `${v.toFixed(0)}%`)} domain={['auto', 'auto']} />
            {metric === 'stock' && <ReferenceLine y={0} stroke={chart.axis} />}
            <Tooltip content={<ChartTooltip formatter={(v) => formatMetric(metric, v)} />} />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 11, color: chart.muted }} />
            {picked.map((r) => (
              <Line key={r} type="monotone" dataKey={r} stroke={regionColor(chart, r)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: chart.surface }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function SectorBarChart() {
  const { sim, cursorIdx, windowStart, region, chart, version, range } = useMarket();
  const data = useMemo(() => {
    const isos = isoListFor(region);
    return SECTORS.map((s) => {
      const now = aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[s.id][cursorIdx]);
      const then = aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[s.id][windowStart]);
      return { name: s.short, full: s.name, growth: now, change: now - then };
    }).sort((a, b) => b.growth - a.growth);
  }, [sim, cursorIdx, windowStart, region, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card title="Sector growth" subtitle={`${region === 'all' ? 'Global' : region} · growth % now (bars), change over ${range.label} in tooltip`} icon={BarChart3} exportName="sector-growth" exportRows={() => data}>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barCategoryGap="28%">
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} interval={0} />
            <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} width={40} tickFormatter={(v) => `${v}%`} />
            <ReferenceLine y={0} stroke={chart.axis} />
            <Tooltip
              cursor={{ fill: chart.grid }}
              content={<ChartTooltip labelFormatter={(l, p) => p?.[0]?.payload.full || l} formatter={(v, p) => `${v.toFixed(1)}%  (${p.payload.change >= 0 ? '+' : ''}${p.payload.change.toFixed(2)} pp)`} />}
            />
            <Bar dataKey="growth" name="Growth" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={d.growth >= 0 ? chart.up : chart.down} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function CountryLeaderboard() {
  const { sim, metric, sector, cursorIdx, windowStart, region, chart, version, select, setTab } = useMarket();
  const def = METRICS[metric];
  const [dir, setDir] = useState('top');
  const data = useMemo(() => {
    const rows = isoListFor(region).map((iso) => ({ iso, name: COUNTRY_BY_ISO3[iso].name, flag: flagEmoji(COUNTRY_BY_ISO3[iso].iso2), v: metricValue(sim, iso, metric, cursorIdx, { windowStart, sector }) }));
    rows.sort((a, b) => (def.goodHigh ? b.v - a.v : a.v - b.v));
    return (dir === 'top' ? rows : rows.reverse()).slice(0, 10);
  }, [sim, metric, sector, cursorIdx, windowStart, region, dir, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const good = (v) => (metric === 'inflation' ? v <= 3 : metric === 'demand' ? v >= 50 : v >= (def.scale.mid ?? 0));

  return (
    <Card
      title={`${dir === 'top' ? 'Leaders' : 'Laggards'} · ${def.short}`}
      subtitle={`${region === 'all' ? 'All countries' : region} · click a bar for details`}
      icon={Trophy}
      exportName={`leaderboard-${metric}`}
      exportRows={() => data.map(({ iso, name, v }) => ({ iso3: iso, country: name, value: v }))}
      actions={<Segmented options={[{ id: 'top', label: 'Best' }, { id: 'bottom', label: 'Worst' }]} value={dir} onChange={setDir} />}
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid stroke={chart.grid} horizontal={false} />
            <XAxis type="number" tick={{ fill: chart.muted }} tickLine={false} axisLine={false} tickFormatter={(v) => (metric === 'demand' ? v : `${v}%`)} />
            <YAxis type="category" dataKey="name" width={104} tick={{ fill: chart.muted, fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip formatter={(v) => formatMetric(metric, v)} />} />
            <Bar dataKey="v" name={def.label} radius={[0, 4, 4, 0]} isAnimationActive={false} onClick={(d) => { setTab('overview'); select({ type: 'country', id: d.iso }); }} className="cursor-pointer">
              {data.map((d) => <Cell key={d.iso} fill={good(d.v) ? chart.up : chart.down} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export default function SectorDashboard() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3"><SectorTracker /></div>
        <div className="xl:col-span-2"><TrendingNow limit={8} /></div>
      </div>
      <RegionalTrendChart />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectorBarChart />
        <CountryLeaderboard />
      </div>
    </div>
  );
}

