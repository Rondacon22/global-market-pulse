import { useEffect, useMemo, useRef } from 'react';
import { X, Star, MapPin, Users, Smartphone, Wifi, Building2, GraduationCap, AlertTriangle, GitCompare, PieChart } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import OfficialFigures from './OfficialFigures';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { CITY_BY_ID } from '../data/cities';
import { SECTORS } from '../data/sectors';
import { METRICS, pctChange, diff, metricValue, formatMetric, demandIndex } from '../engine/metrics';
import { countryDemographics } from '../engine/demographics';
import { dayLabel, fmtPop, fmtUsd, timeAgo } from '../utils/format';
import { ChartTooltip, Delta, ExportMenu, SeverityBadge, Stat } from './ui';
import { WEATHER_TYPES, ZONE_BY_ID } from '../data/weather';
import { assessImpact, eventLabel, eventStatus } from '../engine/weather';
import { tickDate } from '../utils/format';

function trendSummary({ name, c, idx, rangeDays, rangeLabel, sectors }) {
  const g = c.hist.growth[idx];
  const inf = c.hist.inflation[idx];
  const infCh = diff(c.hist.inflation, idx, 30);
  const ret = pctChange(c.hist.stock, idx, rangeDays - 1);
  const conf = c.hist.confidence[idx];
  const best = sectors[0];
  const worst = sectors[sectors.length - 1];
  const pace = g >= 5 ? 'expanding rapidly' : g >= 2.5 ? 'growing steadily' : g >= 0.8 ? 'growing slowly' : g >= 0 ? 'stagnating' : 'contracting';
  const infTxt = Math.abs(infCh) < 0.3 ? 'stable' : infCh > 0 ? 'rising' : 'easing';
  const confTxt = conf >= 60 ? 'upbeat' : conf >= 45 ? 'steady' : conf >= 35 ? 'soft' : 'weak';
  return `${name}'s market is ${pace} at ${g.toFixed(1)}%, with inflation ${infTxt} at ${inf.toFixed(1)}%. The ${c.meta.stockIndex} is ${ret >= 0 ? 'up' : 'down'} ${Math.abs(ret).toFixed(1)}% over ${rangeLabel}. ${best.name} leads (${best.v >= 0 ? '+' : ''}${best.v.toFixed(1)}%) while ${worst.name} lags (${worst.v.toFixed(1)}%). Consumer mood is ${confTxt}.`;
}

function MiniBar({ parts }) {
  return (
    <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full">
      {parts.map((p) => (
        <div key={p.label} style={{ width: `${p.v}%`, background: p.color }} title={`${p.label}: ${p.v.toFixed(0)}%`} />
      ))}
    </div>
  );
}

export default function DetailPanel() {
  const { selection, select, sim, cursorIdx, range, metric, sector, windowStart, watchlist, toggleWatch, activeAlerts, chart, version, setTab, N } = useMarket();
  const ref = useRef(null);
  const open = selection?.type === 'country' || selection?.type === 'city';
  // Escape closes the panel.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) select(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, select]);

  const ctx = useMemo(() => {
    if (!selection || (selection.type !== 'country' && selection.type !== 'city')) return null;
    const isCity = selection.type === 'city';
    const city = isCity ? CITY_BY_ID[selection.id] : null;
    const iso3 = isCity ? city.iso3 : selection.id;
    const meta = COUNTRY_BY_ISO3[iso3];
    const c = sim.countries[iso3];
    const idx = cursorIdx;
    const specialtyId = city ? SECTORS.find((s) => s.name === city.specialty)?.id : null;

    const sectors = SECTORS.map((s) => {
      const boost = specialtyId === s.id ? 1.5 : 0;
      const v = c.sectorHist[s.id][idx] + boost;
      const prev = c.sectorHist[s.id][Math.max(0, idx - 30)] + boost;
      return { id: s.id, name: s.name, v, ch: v - prev, demand: demandIndex(c, idx, s.id) };
    }).sort((a, b) => b.v - a.v);

    // 12-month sparkline: monthly samples of the selected metric (index level for stocks).
    const spark = [];
    for (let k = 11; k >= 0; k -= 1) {
      const i = Math.max(0, idx - k * 30);
      let v;
      if (isCity) v = sim.cities[city.id].hist[i];
      else if (metric === 'stock') v = c.hist.stock[i];
      else v = metricValue(sim, iso3, metric, i, { windowStart: 0, sector });
      spark.push({ label: dayLabel(i, N, 'month'), v });
    }
    const demo = countryDemographics(iso3);
    const alerts = activeAlerts.filter((a) => a.iso3 === iso3).sort((a, b) => b.time - a.time);
    return { isCity, city, iso3, meta, c, idx, sectors, spark, demo, alerts };
  }, [selection, sim, cursorIdx, metric, sector, activeAlerts, version, N]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ctx) return null;
  const { isCity, city, iso3, meta, c, idx, sectors, spark, demo, alerts } = ctx;
  const name = isCity ? city.name : meta.name;
  const watched = watchlist.countries.includes(iso3);
  const sparkMetricLabel = isCity ? 'Market activity index' : metric === 'stock' ? `${meta.stockIndex} level` : METRICS[metric].label;
  const sparkUp = spark[spark.length - 1].v >= spark[0].v;
  const sparkColor = (METRICS[metric].goodHigh || isCity || metric === 'stock' ? sparkUp : !sparkUp) ? chart.up : chart.down;

  const pyramid = demo.pyramid.slice().reverse().map((b) => ({ band: b.band, Male: -b.male, Female: b.female }));
  const cityAdj = isCity ? { urban: 100, internet: Math.min(99, demo.internet + 8), smartphone: Math.min(98, demo.smartphone + 9) } : {};

  const exportRows = () => [
    { field: 'name', value: name },
    { field: 'growth_pct', value: c.hist.growth[idx] },
    { field: 'inflation_pct', value: c.hist.inflation[idx] },
    { field: 'spending_yoy_pct', value: c.hist.spending[idx] },
    { field: 'stock_window_return_pct', value: pctChange(c.hist.stock, idx, idx - windowStart) },
    { field: 'fx_7d_pct', value: pctChange(c.hist.fx, idx, 7) },
    { field: 'confidence', value: c.hist.confidence[idx] },
    ...sectors.map((s) => ({ field: `sector_${s.id}_growth_pct`, value: s.v })),
    ...spark.map((p) => ({ field: `spark_${p.label}`, value: p.v })),
  ];

  return (
    <div className="fixed inset-0 z-[1250] sm:inset-auto sm:bottom-0 sm:right-0 sm:top-14 sm:w-[440px]">
      <button type="button" className="absolute inset-0 bg-black/40 sm:hidden" aria-label="Close panel" onClick={() => select(null)} />
      <aside ref={ref} className="absolute inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-2xl border-l border-line bg-panel shadow-2xl animate-slideIn sm:inset-0 sm:rounded-none" aria-label={`${name} details`}>
        <header className="flex items-start gap-3 border-b border-line px-4 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-raised text-2xl">{isCity ? <MapPin className="text-accent" size={20} /> : flagEmoji(meta.iso2)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold text-fg">{name}</h2>
            <p className="truncate text-xs text-muted">
              {isCity ? (
                <button type="button" className="hover:text-accent" onClick={() => select({ type: 'country', id: iso3 })}>{flagEmoji(meta.iso2)} {meta.name}</button>
              ) : meta.region}
              {' · '}{isCity ? `${city.tier} ${city.specialty.toLowerCase()} hub` : `${meta.currency} · ${meta.stockIndex}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5" data-no-export="true">
            <button type="button" className="icon-btn" onClick={() => toggleWatch('countries', iso3)} title={watched ? 'Remove from watchlist' : 'Add to watchlist'} aria-label="Toggle watchlist">
              <Star size={15} className={watched ? 'fill-warn text-warn' : ''} />
            </button>
            <ExportMenu targetRef={ref} rows={exportRows} filename={`${name.toLowerCase().replace(/\s+/g, '-')}-detail`} />
            <button type="button" className="icon-btn" onClick={() => select(null)} aria-label="Close"><X size={15} /></button>
          </div>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 scroll-thin">
          {/* Key metrics */}
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Growth" value={formatMetric('growth', c.hist.growth[idx])} sub={<Delta value={diff(c.hist.growth, idx, 30)} unit="pp" />} />
            <Stat label="Inflation" value={`${c.hist.inflation[idx].toFixed(1)}%`} sub={<Delta value={diff(c.hist.inflation, idx, 30)} unit="pp" invert />} />
            <Stat label="Spending" value={formatMetric('spending', c.hist.spending[idx])} sub={<span className="text-faint">YoY</span>} />
            <Stat label={isCity ? 'Activity 5d' : 'Index 1d'} value={<Delta value={isCity ? pctChange(sim.cities[city.id].hist, idx, 5) : pctChange(c.hist.stock, idx, 1)} digits={2} />} sub={<span>{range.label}: <Delta value={pctChange(c.hist.stock, idx, idx - windowStart)} showArrow={false} /></span>} />
            <Stat label={`${meta.currency} 7d`} value={<Delta value={pctChange(c.hist.fx, idx, 7)} digits={2} />} sub={<span className="text-faint">vs USD</span>} />
            <Stat label="Confidence" value={c.hist.confidence[idx].toFixed(0)} sub={<Delta value={diff(c.hist.confidence, idx, 14)} unit=" pts" />} />
          </div>

          <div className="rounded-xl border border-accent/25 bg-accent/5 p-3">
            <div className="label text-accent">Trend summary</div>
            <p className="text-sm leading-relaxed text-fg">{trendSummary({ name, c, idx, rangeDays: range.days, rangeLabel: range.label === '1Y' ? 'the past year' : range.label === '6M' ? 'six months' : '30 days', sectors })}</p>
          </div>

          {alerts.length > 0 && (
            <div>
              <div className="label flex items-center gap-1"><AlertTriangle size={11} /> Active alerts</div>
              <ul className="space-y-1.5">
                {alerts.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 rounded-lg border border-line bg-raised p-2 text-xs">
                    <SeverityBadge severity={a.severity} compact />
                    <span className="flex-1"><b className="text-fg">{a.metric}</b> <span className="num">{a.change > 0 ? '+' : ''}{a.change.toFixed(1)}{a.unit === '%' ? '%' : ` ${a.unit}`}</span> <span className="text-muted">({a.window}) — {a.message}</span></span>
                    <span className="shrink-0 text-faint">{timeAgo(a.time)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(() => {
            const T = sim.tick - (N - 1 - idx);
            const wx = sim.weatherLog.filter((e) => e.iso3 === iso3 && ['forecast', 'active'].includes(eventStatus(e, T)));
            if (!wx.length) return null;
            return (
              <div>
                <div className="label">Weather risks</div>
                <ul className="space-y-1.5">
                  {wx.map((e) => {
                    const imp = assessImpact(e);
                    return (
                      <li key={e.id}>
                        <button type="button" onClick={() => select({ type: 'weather', id: e.id }, { fly: false })} className="flex w-full items-center gap-2 rounded-lg border border-line bg-raised p-2 text-left text-xs hover:border-accent/40">
                          <span className="text-base" aria-hidden>{WEATHER_TYPES[e.type].icon}</span>
                          <span className="min-w-0 flex-1">
                            <b className="text-fg">{eventLabel(e)}</b> <span className="text-muted">· {ZONE_BY_ID[e.zone].name} · {eventStatus(e, T) === 'active' ? 'now' : `from ${tickDate(e.tStart, sim.tick)}`}</span>
                            <span className="block truncate text-muted">{imp.items.slice(0, 2).map((i) => `${i.label} ${i.dir > 0 ? '↑' : '↓'}`).join(' · ')}</span>
                          </span>
                          <span className="shrink-0 font-semibold" style={{ color: imp.color }}>{imp.score}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })()}

          {/* 12-month sparkline */}
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <div className="label mb-0">12-month trend</div>
              <span className="text-[11px] text-muted">{sparkMetricLabel}</span>
            </div>
            <div className="h-28 rounded-lg border border-line bg-raised/50 px-1 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={spark} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                  <defs>
                    <linearGradient id="dpSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={sparkColor} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={sparkColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="label" tick={{ fill: chart.muted, fontSize: 9 }} tickLine={false} axisLine={false} interval={2} padding={{ left: 14, right: 14 }} />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip content={<ChartTooltip formatter={(v) => (metric === 'stock' || isCity ? v.toFixed(0) : v.toFixed(2))} />} />
                  <Area type="monotone" dataKey="v" name={sparkMetricLabel} stroke={sparkColor} strokeWidth={2} fill="url(#dpSpark)" dot={{ r: 2, fill: sparkColor, strokeWidth: 0 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top sectors */}
          <div>
            <div className="label">Top-performing sectors</div>
            <ul className="space-y-1.5">
              {sectors.map((s, i) => {
                const max = Math.max(...sectors.map((x) => Math.abs(x.v)), 1);
                return (
                  <li key={s.id} className="flex items-center gap-2 text-xs">
                    <span className="w-24 shrink-0 truncate text-muted">{i < 3 && <span className="mr-1 text-warn">★</span>}{s.name}</span>
                    <div className="relative h-2 flex-1 rounded-full bg-raised">
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(Math.abs(s.v) / max) * 100}%`, background: s.v >= 0 ? chart.up : chart.down, opacity: i < 3 ? 1 : 0.55 }} />
                    </div>
                    <span className="num w-12 text-right font-semibold text-fg">{s.v.toFixed(1)}%</span>
                    <Delta value={s.ch} unit="" className="w-12 justify-end text-[11px]" />
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-[10px] text-faint">Sector growth %, change vs 30 days earlier (pp).</p>
          </div>

          {!isCity && <OfficialFigures meta={meta} />}

          {/* Demographics */}
          <div>
            <div className="label flex items-center gap-1"><Users size={11} /> Demographic breakdown{isCity && ' (metro estimate)'}</div>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Population" value={fmtPop(isCity ? city.populationM : meta.populationM)} />
              <Stat label="Median age" value={meta.medianAge.toFixed(1)} />
              <Stat label="GDP / capita" value={fmtUsd(meta.gdpPerCapita)} />
            </div>
            <div className="mt-3 grid grid-cols-5 gap-3">
              <div className="col-span-3 h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pyramid} layout="vertical" stackOffset="sign" barCategoryGap={1} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                    <CartesianGrid horizontal={false} stroke={chart.grid} />
                    <XAxis type="number" hide domain={['dataMin', 'dataMax']} />
                    <YAxis type="category" dataKey="band" width={34} tick={{ fill: chart.muted, fontSize: 8 }} tickLine={false} axisLine={false} interval={1} />
                    <Tooltip content={<ChartTooltip formatter={(v) => `${Math.abs(v).toFixed(1)}%`} />} />
                    <Bar dataKey="Male" stackId="p" fill={chart.series[0]} radius={[2, 0, 0, 2]} isAnimationActive={false} />
                    <Bar dataKey="Female" stackId="p" fill={chart.series[4]} radius={[0, 2, 2, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
                <div className="flex justify-center gap-3 text-[10px] text-muted">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: chart.series[0] }} />Male</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: chart.series[4] }} />Female</span>
                </div>
              </div>
              <div className="col-span-2 space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-muted"><span className="flex items-center gap-1"><Building2 size={11} />Urban</span><b className="num text-fg">{(cityAdj.urban ?? demo.urban).toFixed(0)}%</b></div>
                  <MiniBar parts={[{ label: 'Urban', v: cityAdj.urban ?? demo.urban, color: chart.series[0] }, { label: 'Rural', v: 100 - (cityAdj.urban ?? demo.urban), color: chart.neutral }]} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted"><span>♀ / ♂</span><b className="num text-fg">{demo.female.toFixed(0)} / {demo.male.toFixed(0)}</b></div>
                  <MiniBar parts={[{ label: 'Female', v: demo.female, color: chart.series[4] }, { label: 'Male', v: demo.male, color: chart.series[0] }]} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted"><span className="flex items-center gap-1"><Wifi size={11} />Internet</span><b className="num text-fg">{(cityAdj.internet ?? demo.internet).toFixed(0)}%</b></div>
                  <MiniBar parts={[{ label: 'Online', v: cityAdj.internet ?? demo.internet, color: chart.series[2] }, { label: 'Offline', v: 100 - (cityAdj.internet ?? demo.internet), color: chart.neutral }]} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted"><span className="flex items-center gap-1"><Smartphone size={11} />Smartphone</span><b className="num text-fg">{(cityAdj.smartphone ?? demo.smartphone).toFixed(0)}%</b></div>
                  <MiniBar parts={[{ label: 'Smartphone', v: cityAdj.smartphone ?? demo.smartphone, color: chart.series[2] }, { label: 'None', v: 100 - (cityAdj.smartphone ?? demo.smartphone), color: chart.neutral }]} />
                </div>
              </div>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div>
                <div className="mb-1 text-muted">Income distribution (annual USD per person)</div>
                <MiniBar parts={demo.income.map((b, i) => ({ label: b.label, v: b.share, color: [chart.series[7], chart.series[3], chart.series[2], chart.series[0]][i] }))} />
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted">
                  {demo.income.map((b, i) => (
                    <span key={b.id} className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: [chart.series[7], chart.series[3], chart.series[2], chart.series[0]][i] }} />{b.label.split(' (')[0]} {b.share.toFixed(0)}%</span>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1 text-muted"><GraduationCap size={11} /> Education attainment</div>
                <MiniBar parts={demo.education.map((e, i) => ({ label: e.label, v: e.share, color: [chart.neutral, chart.series[6], chart.series[0]][i] }))} />
                <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-muted">
                  {demo.education.map((e, i) => (
                    <span key={e.id} className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: [chart.neutral, chart.series[6], chart.series[0]][i] }} />{e.label} {e.share.toFixed(0)}%</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pb-2" data-no-export="true">
            <button type="button" className="btn text-xs" onClick={() => setTab('demographics')}><PieChart size={13} /> Demographics</button>
            <button type="button" className="btn text-xs" onClick={() => setTab('compare')}><GitCompare size={13} /> Compare</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
