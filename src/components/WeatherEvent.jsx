import { useEffect, useMemo, useRef } from 'react';
import { X, MapPin, CalendarRange, ShieldCheck, Map as MapIcon, BellRing } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { ZONE_BY_ID, WEATHER_TYPES, COMMODITY_BY_ID } from '../data/weather';
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { assessImpact, eventLabel, eventStatus, eventConfidence, explainEvent, intensityWord, zoneForecast } from '../engine/weather';
import { tickDate } from '../utils/format';
import { ExportMenu, SeverityBadge, Sparkline } from './ui';

const STATUS_LABEL = { forecast: 'Forecast', active: 'Under way', ended: 'Ended', unknown: 'Not yet forecast' };
const STATUS_TONE = { forecast: 'bg-warn/15 text-warn ring-warn/30', active: 'bg-down/15 text-down ring-down/30', ended: 'bg-raised text-muted ring-line', unknown: 'bg-raised text-muted ring-line' };

export function ImpactBadge({ score, color }) {
  return (
    <span className="badge ring-1" style={{ background: `${color}22`, color: `color-mix(in srgb, ${color} 45%, rgb(var(--fg)))`, boxShadow: `inset 0 0 0 1px ${color}55` }}>
      {score} impact
    </span>
  );
}

function ImpactRow({ it }) {
  const up = it.dir > 0;
  const unit = it.kind === 'price' ? ' pp' : '%';
  return (
    <li className="flex items-center gap-2 text-xs" title={it.why}>
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-bold ${up ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`} aria-label={up ? 'up' : 'down'}>{up ? '↑' : '↓'}</span>
      <span className="min-w-0 flex-1 truncate text-fg">{it.label}</span>
      <span className="num shrink-0 font-semibold text-fg">{up ? '+' : '−'}{it.pct[0]}–{it.pct[1]}{unit}</span>
    </li>
  );
}

/** Card for one weather event. `tick` = the day being viewed (live or replay). */
export function WeatherEventCard({ ev, tick, nowTick, compact = false, onOpen }) {
  const zone = ZONE_BY_ID[ev.zone];
  const country = COUNTRY_BY_ISO3[ev.iso3];
  const imp = assessImpact(ev);
  const status = eventStatus(ev, tick);
  const conf = Math.round(eventConfidence(ev, tick) * 100);
  const fmt = (t) => tickDate(t, nowTick);
  const commodities = imp.items.filter((i) => i.kind === 'commodity');
  const others = imp.items.filter((i) => i.kind !== 'commodity');
  const def = WEATHER_TYPES[ev.type];

  return (
    <article className="flex h-full flex-col rounded-xl border border-line bg-raised/50 p-3.5" style={{ boxShadow: `inset 3px 0 0 ${imp.color}` }}>
      <header className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl" style={{ background: `${def.color}22` }} aria-hidden>{def.icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-fg">{intensityWord(ev.intensity)} {eventLabel(ev).toLowerCase()}</h3>
          <p className="flex items-center gap-1 truncate text-xs text-muted"><MapPin size={11} className="shrink-0" />{zone.name} · {flagEmoji(country.iso2)} {country.name}</p>
        </div>
        <ImpactBadge score={imp.score} color={imp.color} />
      </header>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className={`badge ring-1 ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>
        <span className="flex items-center gap-1"><CalendarRange size={11} />{fmt(ev.tStart)} – {fmt(ev.tEnd)}</span>
        <span className="flex items-center gap-1" title="Forecast confidence"><ShieldCheck size={11} />{conf}% confidence</span>
      </div>

      {compact ? (
        <ul className="mt-3 space-y-1" aria-label="Biggest expected effects">
          {imp.items.slice().sort((a, b) => Math.abs(b.mid ?? b.pct[1]) - Math.abs(a.mid ?? a.pct[1])).slice(0, 3).map((it) => <ImpactRow key={`${it.kind}${it.id}`} it={it} />)}
        </ul>
      ) : (
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {commodities.length > 0 && (
          <div>
            <div className="label mb-1">Commodities</div>
            <ul className="space-y-1">{commodities.slice(0, 6).map((it) => <ImpactRow key={`${it.kind}${it.id}`} it={it} />)}</ul>
          </div>
        )}
        {others.length > 0 && (
          <div className={commodities.length ? '' : 'sm:col-span-2'}>
            <div className="label mb-1">Sectors &amp; prices</div>
            <ul className="space-y-1">{others.slice(0, 6).map((it) => <ImpactRow key={`${it.kind}${it.id}`} it={it} />)}</ul>
          </div>
        )}
      </div>
      )}

      {!compact && <p className="mt-3 text-xs leading-relaxed text-muted">{explainEvent(ev, tick, fmt)}</p>}

      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        {!compact && <span className="text-[10px] uppercase tracking-wider text-faint">Markets</span>}
        {!compact && imp.markets.map((iso) => <span key={iso} className="rounded bg-panel px-1.5 py-0.5 text-[11px] text-muted ring-1 ring-line" title={COUNTRY_BY_ISO3[iso]?.name}>{flagEmoji(COUNTRY_BY_ISO3[iso]?.iso2 || 'UN')} {iso}</span>)}
        {compact && imp.items.length > 3 && <span className="text-[11px] text-faint">+{imp.items.length - 3} more effects</span>}
        {onOpen && <button type="button" className="chip ml-auto" onClick={() => onOpen(ev)}><MapIcon size={11} /> Details</button>}
      </div>
    </article>
  );
}

/** Side panel opened by clicking a storm on the map, an event card, or a weather alert. */
export function WeatherEventPanel() {
  const { selection, select, sim, N, cursorIdx, version, chart, alerts } = useMarket();
  const ref = useRef(null);
  const ev = selection?.type === 'weather' ? sim.weatherLog.find((e) => e.id === selection.id) : null;
  const T = sim.tick - (N - 1 - cursorIdx);
  // Escape closes the panel.
  useEffect(() => {
    if (!ev) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) select(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ev, select]);

  const data = useMemo(() => {
    if (!ev) return null;
    const imp = assessImpact(ev);
    const zone = ZONE_BY_ID[ev.zone];
    const fc = zoneForecast(zone, T, sim.weatherLog, 7);
    const topCommodity = imp.items.find((i) => i.kind === 'commodity');
    let spark = null;
    if (topCommodity) {
      const hist = sim.commodities[topCommodity.id].hist;
      const from = Math.max(0, (N - 1) - (sim.tick - ev.tAnn) - 10);
      spark = hist.slice(from).map((v) => ({ v }));
    }
    return { imp, zone, fc, topCommodity, spark };
  }, [ev, T, sim, N, version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ev || !data) return null;
  const { imp, fc, topCommodity, spark } = data;
  const related = alerts.filter((a) => a.eventId === ev.id).slice(0, 3);

  return (
    <div className="fixed inset-0 z-[1250] sm:inset-auto sm:bottom-0 sm:right-0 sm:top-14 sm:w-[440px]">
      <button type="button" className="absolute inset-0 bg-black/40 sm:hidden" aria-label="Close panel" onClick={() => select(null)} />
      <aside ref={ref} className="absolute inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-2xl border-l border-line bg-panel shadow-2xl animate-slideIn sm:inset-0 sm:rounded-none" aria-label="Weather event details">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="card-title">Weather &amp; market impact</h2>
          <div className="flex items-center gap-1.5" data-no-export="true">
            <ExportMenu
              targetRef={ref}
              filename={`weather-${ev.id}`}
              rows={() => imp.items.map((i) => ({ event: eventLabel(ev), zone: data.zone.name, item: i.label, kind: i.kind, direction: i.dir > 0 ? 'up' : 'down', low: i.pct[0], high: i.pct[1], why: i.why }))}
            />
            <button type="button" className="icon-btn" onClick={() => select(null)} aria-label="Close"><X size={15} /></button>
          </div>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 scroll-thin">
          <WeatherEventCard ev={ev} tick={T} nowTick={sim.tick} />

          {related.length > 0 && (
            <div>
              <div className="label flex items-center gap-1"><BellRing size={11} /> Alerts raised</div>
              <ul className="space-y-1.5">
                {related.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 rounded-lg border border-line bg-raised p-2 text-xs">
                    <SeverityBadge severity={a.severity} compact />
                    <span className="text-muted">{a.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="label">7-day forecast · {data.zone.name}</div>
            <div className="grid grid-cols-8 gap-1 text-center">
              {fc.map((d, k) => (
                <div key={d.tick} className={`rounded-lg border px-0.5 py-1.5 ${d.eventId === ev.id ? 'border-warn/50 bg-warn/10' : 'border-line bg-raised/60'}`}>
                  <div className="text-[10px] text-faint">{k === 0 ? 'Now' : tickDate(d.tick, sim.tick, 'weekday')}</div>
                  <div className="text-lg leading-6" title={d.condition}>{d.icon}</div>
                  <div className="num text-[11px] font-semibold text-fg">{d.tMax}°</div>
                  <div className="num text-[10px] text-faint">{d.tMin}°</div>
                  <div className="num text-[10px] text-accent">{d.snow ? `${d.snow}cm` : `${d.rain}mm`}</div>
                </div>
              ))}
            </div>
          </div>

          {topCommodity && spark && (
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="label mb-0">{COMMODITY_BY_ID[topCommodity.id].name} since the forecast</span>
                <span className="num text-xs text-muted">{sim.commodities[topCommodity.id].cur.toFixed(COMMODITY_BY_ID[topCommodity.id].dp)} {COMMODITY_BY_ID[topCommodity.id].unit}</span>
              </div>
              <div className="h-20 rounded-lg border border-line bg-raised/50 px-1 pt-1">
                <Sparkline data={spark} color={spark[spark.length - 1].v >= spark[0].v ? chart.up : chart.down} height={72} />
              </div>
            </div>
          )}

          <p className="text-[11px] leading-snug text-faint">
            Estimates come from the Market Impact Engine: typical effects for this kind of event, scaled by its intensity and what the area produces. Simulated forecast; connect OpenWeatherMap, Tomorrow.io or NOAA for real data.
          </p>
        </div>
      </aside>
    </div>
  );
}
