import { TIPS, EMPTY } from '../onboarding/content';
import { useMemo, useState } from 'react';
import { CloudSun, Wheat, LineChart as LineIcon, CalendarDays, Activity, AlertTriangle, Flame } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMarket } from '../store/MarketContext';
import { WEATHER_TYPES, WEATHER_TYPE_LIST, WEATHER_ZONES, ZONE_BY_ID, COMMODITIES, COMMODITY_BY_ID } from '../data/weather';
import { COUNTRY_BY_ISO3 } from '../data/countries';
import { SECTORS, SECTOR_BY_ID } from '../data/sectors';
import { assessImpact, eventLabel, eventStatus, zoneForecast, SCORE_LEVELS } from '../engine/weather';
import { aggregate, isoListFor, pctChange } from '../engine/metrics';
import { tickDate, dayLabel } from '../utils/format';
import { Card, ChartTooltip, Delta, Empty, Segmented, SectionSwitch, Sparkline } from './ui';
import { WeatherEventCard, ImpactBadge } from './WeatherEvent';

const SCORE_RANK = { Low: 0, Medium: 1, High: 2, Severe: 3 };

function useViewTick() {
  const { sim, N, cursorIdx } = useMarket();
  return sim.tick - (N - 1 - cursorIdx);
}

/* --------------------------- event list --------------------------- */

function EventsBoard() {
  const { sim, region, select, version, weatherType: type, setWeatherType: setType } = useMarket();
  const T = useViewTick();
  const [view, setView] = useState('upcoming');
  const [minScore, setMinScore] = useState('Low');
  const [shown, setShown] = useState(6);

  const events = useMemo(() => sim.weatherLog
    .filter((ev) => {
      const st = eventStatus(ev, T);
      if (view === 'upcoming' ? !(st === 'forecast' || st === 'active') : !(st === 'ended' && ev.tEnd >= T - 30)) return false;
      if (type !== 'all' && ev.type !== type) return false;
      if (region !== 'all' && COUNTRY_BY_ISO3[ev.iso3]?.region !== region) return false;
      return SCORE_RANK[assessImpact(ev).score] >= SCORE_RANK[minScore];
    })
    .sort((a, b) => (view === 'upcoming'
      ? SCORE_RANK[assessImpact(b).score] - SCORE_RANK[assessImpact(a).score] || a.tStart - b.tStart
      : b.tEnd - a.tEnd)), [sim, T, view, type, minScore, region, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card
      title="Weather scenarios & market impact"
      info={TIPS.weather}
      subtitle={`Simulated storms used for price forecasts${region === 'all' ? '' : ` · ${region}`}. Real weather is on the Weather map.`}
      icon={CloudSun}
      exportName="weather-events"
      exportRows={() => events.map((ev) => {
        const imp = assessImpact(ev);
        return {
          event: eventLabel(ev), zone: ZONE_BY_ID[ev.zone].name, country: ev.iso3, status: eventStatus(ev, T),
          start: tickDate(ev.tStart, sim.tick), end: tickDate(ev.tEnd, sim.tick), impact: imp.score,
          effects: imp.items.map((i) => `${i.label} ${i.dir > 0 ? '+' : '-'}${i.pct[0]}-${i.pct[1]}`).join('; '),
        };
      })}
    >
      <Summary />
      <div className="mb-3 flex flex-wrap items-center gap-2" data-no-export="true">
        <Segmented options={[{ id: 'upcoming', label: 'Now & next 7 days' }, { id: 'past', label: 'Past 30 days' }]} value={view} onChange={setView} />
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
          <span className="hidden sm:inline">Min impact</span>
          <select className="input w-auto py-1 text-xs" aria-label="Minimum impact" value={minScore} onChange={(e) => setMinScore(e.target.value)}>
            {SCORE_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.id}</option>)}
          </select>
        </label>
        <div className="-mx-1 flex w-full gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:w-auto sm:flex-wrap sm:overflow-visible">
          <button type="button" className={`chip shrink-0 ${type === 'all' ? 'chip-on' : ''}`} onClick={() => setType('all')}>All types</button>
          {WEATHER_TYPE_LIST.map((t) => (
            <button key={t.id} type="button" className={`chip shrink-0 ${type === t.id ? 'chip-on' : ''}`} onClick={() => setType(t.id)}><span aria-hidden>{t.icon}</span>{t.label}</button>
          ))}
        </div>
      </div>
      {events.length === 0 ? <Empty>{EMPTY.weather}</Empty> : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {events.slice(0, shown).map((ev) => (
            <WeatherEventCard key={ev.id} ev={ev} tick={T} nowTick={sim.tick} compact onOpen={() => select({ type: 'weather', id: ev.id })} />
          ))}
        </div>
      )}
      {events.length > shown && (
        <button type="button" className="btn mt-3 w-full sm:w-auto" onClick={() => setShown((n) => n + 6)}>Show more ({events.length - shown} more)</button>
      )}
    </Card>
  );
}

/* --------------------------- commodity board --------------------------- */

function CommodityBoard() {
  const { sim, chart, version, N, cursorIdx } = useMarket();
  const T = useViewTick();
  const rows = useMemo(() => COMMODITIES.map((c) => {
    const h = sim.commodities[c.id].hist;
    let pressure = 0;
    sim.weatherLog.forEach((ev) => {
      const st = eventStatus(ev, T);
      if (st !== 'forecast' && st !== 'active') return;
      assessImpact(ev).items.forEach((i) => { if (i.kind === 'commodity' && i.id === c.id) pressure += i.dir * i.mid; });
    });
    return {
      ...c,
      price: h[cursorIdx],
      d7: pctChange(h, cursorIdx, 7),
      d30: pctChange(h, cursorIdx, 30),
      pressure,
      spark: h.slice(Math.max(0, cursorIdx - 29), cursorIdx + 1).map((v) => ({ v })),
    };
  }), [sim, T, cursorIdx, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card
      title="Commodities"
      subtitle="Price, recent change and the weather pressure from current forecasts"
      icon={Wheat}
      exportName="commodities"
      exportRows={() => rows.map(({ id, name, unit, price, d7, d30, pressure }) => ({ id, name, unit, price, change_7d_pct: d7, change_30d_pct: d30, weather_pressure_pct: pressure }))}
      bodyClass="p-0"
    >
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-[10px] uppercase tracking-wider text-faint">
            <tr>
              <th className="px-4 py-2 font-semibold">Commodity</th>
              <th className="px-2 py-2 text-right font-semibold">Price</th>
              <th className="px-2 py-2 text-right font-semibold">7d</th>
              <th className="px-2 py-2 text-right font-semibold">30d</th>
              <th className="px-2 py-2 font-semibold">30-day trend</th>
              <th className="px-4 py-2 text-right font-semibold" title="Sum of expected moves from forecast and active weather events">Weather pressure</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line/50">
                <td className="px-4 py-2 font-medium text-fg">{r.name}</td>
                <td className="num whitespace-nowrap px-2 py-2 text-right text-fg">{r.price.toFixed(r.dp)} <span className="text-[10px] text-faint">{r.unit}</span></td>
                <td className="px-2 py-2 text-right"><Delta value={r.d7} showArrow={false} /></td>
                <td className="px-2 py-2 text-right"><Delta value={r.d30} showArrow={false} /></td>
                <td className="w-28 px-2 py-1"><Sparkline data={r.spark} color={r.d30 >= 0 ? chart.up : chart.down} height={26} /></td>
                <td className="num whitespace-nowrap px-4 py-2 text-right text-xs">
                  {Math.abs(r.pressure) < 0.25 ? <span className="text-faint">—</span> : (
                    <span className={`font-semibold ${r.pressure > 0 ? 'text-warn' : 'text-up'}`}>{r.pressure > 0 ? '↑' : '↓'} {r.pressure > 0 ? '+' : ''}{r.pressure.toFixed(1)}%</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* --------------------------- weather vs market --------------------------- */

function WeatherVsMarket() {
  const { sim, chart, version, N, windowStart, cursorIdx, range, select } = useMarket();
  const [target, setTarget] = useState('wheat');
  const isCommodity = !!COMMODITY_BY_ID[target];
  const label = isCommodity ? `${COMMODITY_BY_ID[target].name} price` : `${SECTOR_BY_ID[target].name} sector growth (global)`;
  const idxOf = (tick) => (N - 1) - (sim.tick - tick);

  const { data, events } = useMemo(() => {
    const isos = isoListFor('all');
    const step = Math.max(1, Math.floor((cursorIdx - windowStart) / 120));
    const pts = [];
    for (let i = windowStart; i <= cursorIdx; i += step) {
      const v = isCommodity
        ? sim.commodities[target].hist[i]
        : aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[target][i]);
      pts.push({ i, v });
    }
    const series = isCommodity ? sim.commodities[target].hist : null;
    const evs = sim.weatherLog
      .map((ev) => ({ ev, item: assessImpact(ev).items.find((it) => it.id === target && (isCommodity ? it.kind === 'commodity' : it.kind === 'sector')) }))
      .filter(({ ev, item }) => item && idxOf(ev.tEnd) >= windowStart && idxOf(ev.tAnn) <= cursorIdx)
      .map(({ ev, item }) => {
        const a = Math.max(0, idxOf(ev.tAnn));
        const b = Math.min(cursorIdx, idxOf(ev.tEnd));
        const actual = series && b > a ? ((series[b] - series[a]) / series[a]) * 100 : null;
        return { ev, item, x1: Math.max(windowStart, idxOf(ev.tStart)), x2: Math.max(windowStart, b), actual };
      });
    return { data: pts, events: evs };
  }, [sim, target, windowStart, cursorIdx, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card
      title="Weather vs. market"
      subtitle={`${label} · shaded bands = weather events expected to move it · ${range.label}`}
      icon={LineIcon}
      exportName={`weather-vs-${target}`}
      exportRows={() => events.map(({ ev, item, actual }) => ({ event: eventLabel(ev), zone: ZONE_BY_ID[ev.zone].name, start: tickDate(ev.tStart, sim.tick), end: tickDate(ev.tEnd, sim.tick), expected_low: item.dir * item.pct[0], expected_high: item.dir * item.pct[1], actual_pct: actual }))}
      actions={(
        <select className="input w-auto py-1 text-xs" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Market to compare" data-no-export="true">
          <optgroup label="Commodities">{COMMODITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          <optgroup label="Sectors">{SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
        </select>
      )}
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -4 }}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis dataKey="i" type="number" domain={[windowStart, cursorIdx]} tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} tickFormatter={(i) => dayLabel(i, N)} minTickGap={36} />
            <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} width={52} domain={['auto', 'auto']} tickFormatter={(v) => (isCommodity ? v.toFixed(COMMODITY_BY_ID[target].dp > 0 ? 1 : 0) : `${v.toFixed(1)}%`)} />
            {events.map(({ ev, x1, x2 }) => (
              <ReferenceArea key={ev.id} x1={x1} x2={Math.max(x1 + 0.5, x2)} fill={WEATHER_TYPES[ev.type].color} fillOpacity={0.16} stroke={WEATHER_TYPES[ev.type].color} strokeOpacity={0.4} ifOverflow="hidden" />
            ))}
            <Tooltip content={<ChartTooltip labelFormatter={(i) => dayLabel(i, N)} formatter={(v) => (isCommodity ? `${v.toFixed(COMMODITY_BY_ID[target].dp)} ${COMMODITY_BY_ID[target].unit}` : `${v.toFixed(2)}%`)} />} />
            <Line type="monotone" dataKey="v" name={label} stroke={chart.series[0]} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {events.length === 0 ? (
        <p className="mt-2 text-xs text-muted">No weather events affected this market in the selected window. Try a longer range or another commodity.</p>
      ) : (
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
          <table className="w-full min-w-[480px] text-xs">
            <thead className="text-left text-[10px] uppercase tracking-wider text-faint">
              <tr><th className="py-1.5 pr-2">Event</th><th className="px-2">Dates</th><th className="px-2">Impact</th><th className="px-2 text-right">Expected</th>{isCommodity && <th className="pl-2 text-right">Actual move</th>}</tr>
            </thead>
            <tbody>
              {events.slice().reverse().slice(0, 8).map(({ ev, item, actual }) => {
                const imp = assessImpact(ev);
                return (
                  <tr key={ev.id} className="cursor-pointer border-t border-line/50 hover:bg-raised" onClick={() => select({ type: 'weather', id: ev.id })}>
                    <td className="py-1.5 pr-2 text-fg"><span aria-hidden>{WEATHER_TYPES[ev.type].icon}</span> {eventLabel(ev)} · {ZONE_BY_ID[ev.zone].name}</td>
                    <td className="num whitespace-nowrap px-2 text-muted">{tickDate(ev.tStart, sim.tick)}–{tickDate(ev.tEnd, sim.tick)}</td>
                    <td className="px-2"><ImpactBadge score={imp.score} color={imp.color} /></td>
                    <td className="num whitespace-nowrap px-2 text-right font-semibold text-fg">{item.dir > 0 ? '+' : '−'}{item.pct[0]}–{item.pct[1]}%</td>
                    {isCommodity && <td className="pl-2 text-right">{actual == null ? '—' : <Delta value={actual} />}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {isCommodity && <p className="mt-1.5 text-[10px] text-faint">Actual move = price change from the day the event was forecast to its last day (or today). Other events and market noise also move prices.</p>}
        </div>
      )}
    </Card>
  );
}

/* --------------------------- 7-day forecast --------------------------- */

function ForecastTable() {
  const { sim, version, region } = useMarket();
  const T = useViewTick();
  const zones = WEATHER_ZONES.filter((z) => region === 'all' || COUNTRY_BY_ISO3[z.iso3]?.region === region);
  const eventZone = sim.weatherLog.find((e) => eventStatus(e, T) !== 'ended' && zones.some((z) => z.id === e.zone))?.zone;
  const [pick, setPick] = useState(null);
  const zoneId = pick && zones.some((z) => z.id === pick) ? pick : eventZone || zones[0]?.id;
  const zone = ZONE_BY_ID[zoneId];
  const days = useMemo(() => (zone ? zoneForecast(zone, T, sim.weatherLog, 7) : []), [zone, T, sim, version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!zone) return null;

  return (
    <Card
      title="7-day forecast"
      subtitle={`${zone.name} · simulated, including scenario storms (real forecasts are on the Weather map)`}
      icon={CalendarDays}
      exportName={`forecast-${zone.id}`}
      exportRows={() => days.map((d) => ({ date: tickDate(d.tick, sim.tick), condition: d.condition, high_c: d.tMax, low_c: d.tMin, rain_mm: d.rain, snow_cm: d.snow, wind_kmh: d.wind }))}
      actions={(
        <select className="input w-auto max-w-[180px] py-1 text-xs" value={zoneId} onChange={(e) => setPick(e.target.value)} aria-label="Location" data-no-export="true">
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      )}
      bodyClass="p-0"
    >
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
        <table className="w-full min-w-[460px] text-sm">
          <thead className="text-left text-[10px] uppercase tracking-wider text-faint">
            <tr><th className="px-4 py-2">Day</th><th className="px-2">Conditions</th><th className="px-2 text-right">High / low</th><th className="px-2 text-right">Rain / snow</th><th className="px-4 text-right">Wind</th></tr>
          </thead>
          <tbody>
            {days.map((d, k) => {
              const ev = d.eventId && sim.weatherLog.find((e) => e.id === d.eventId);
              return (
                <tr key={d.tick} className={`border-t border-line/50 ${ev ? 'bg-warn/5' : ''}`}>
                  <td className="whitespace-nowrap px-4 py-2 text-fg">{k === 0 ? 'Today' : `${tickDate(d.tick, sim.tick, 'weekday')} ${tickDate(d.tick, sim.tick)}`}</td>
                  <td className="px-2 py-2"><span className="mr-1.5 text-base" aria-hidden>{d.icon}</span><span className={ev ? 'font-medium text-warn' : 'text-muted'}>{d.condition}</span></td>
                  <td className="num whitespace-nowrap px-2 text-right text-fg">{d.tMax}° <span className="text-faint">/ {d.tMin}°</span></td>
                  <td className="num whitespace-nowrap px-2 text-right text-muted">{d.snow ? `${d.snow} cm snow` : `${d.rain} mm`}</td>
                  <td className="num whitespace-nowrap px-4 text-right text-muted">{d.wind} km/h</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* --------------------------- summary --------------------------- */

function Summary() {
  const { sim, version } = useMarket();
  const T = useViewTick();
  const s = useMemo(() => {
    const live = sim.weatherLog.filter((ev) => eventStatus(ev, T) === 'active');
    const next = sim.weatherLog.filter((ev) => eventStatus(ev, T) === 'forecast');
    const serious = [...live, ...next].filter((ev) => SCORE_RANK[assessImpact(ev).score] >= 2);
    const pressure = {};
    [...live, ...next].forEach((ev) => assessImpact(ev).items.forEach((i) => { if (i.kind === 'commodity') pressure[i.id] = (pressure[i.id] || 0) + i.dir * i.mid; }));
    const top = Object.entries(pressure).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    return { live: live.length, next: next.length, serious: serious.length, top };
  }, [sim, T, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const item = (Icon, text, tone = 'text-muted') => <span className={`flex items-center gap-1 ${tone}`}><Icon size={12} aria-hidden="true" />{text}</span>;
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" aria-label="Weather summary">
      {item(Activity, <><b className="text-fg">{s.live}</b> under way</>)}
      {item(CalendarDays, <><b className="text-fg">{s.next}</b> in the next 7 days</>)}
      {item(AlertTriangle, <><b className="text-fg">{s.serious}</b> high or severe</>)}
      {s.top && item(Flame, <>Most exposed: <b className="text-fg">{COMMODITY_BY_ID[s.top[0]].name}</b> {s.top[1] > 0 ? '+' : ''}{s.top[1].toFixed(1)}%</>)}
    </p>
  );
}

const SECTIONS = [
  { id: 'events', label: 'Events' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'vs', label: 'Weather vs market' },
  { id: 'forecast', label: '7-day forecast' },
];

export default function WeatherPanel() {
  const [section, setSection] = useState('events');
  return (
    <div className="space-y-4">
      <SectionSwitch label="Weather sections" options={SECTIONS} value={section} onChange={setSection} />
      {section === 'events' && <EventsBoard />}
      {section === 'commodities' && <CommodityBoard />}
      {section === 'vs' && <WeatherVsMarket />}
      {section === 'forecast' && <ForecastTable />}
    </div>
  );
}
