import { useEffect, useMemo, useState } from 'react';
import { BellRing, Star, UserCog, CloudSun } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { clockTime, timeAgo } from '../utils/format';
import { fmtChange } from '../engine/alertEngine';
import { Card, Empty, SeverityBadge } from './ui';

export function AlertRow({ a, onClick, compact = false }) {
  const meta = COUNTRY_BY_ISO3[a.iso3];
  const bar = { critical: 'bg-down', warning: 'bg-warn', watch: 'bg-up' }[a.severity];
  const positive = a.ruleId === 'stock_surge';
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="group relative flex w-full gap-3 overflow-hidden rounded-lg border border-line bg-raised/60 py-2.5 pl-4 pr-3 text-left transition-colors hover:border-accent/40 hover:bg-raised animate-fadeUp"
      >
        <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <SeverityBadge severity={a.severity} />
            <span className="truncate text-sm font-semibold text-fg">{flagEmoji(meta.iso2)} {a.location}</span>
            {a.custom && <span className="badge bg-accent/15 text-accent ring-1 ring-accent/30"><UserCog size={10} /> Custom</span>}
            {a.weather && <span className="badge bg-accent/10 text-accent ring-1 ring-accent/25"><CloudSun size={10} /> Weather</span>}
            {a.escalated && <span className="badge bg-down/10 text-down">↑ escalated</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="font-medium text-fg">{a.metric}</span>
            <span className={`num font-bold ${a.custom ? 'text-fg' : positive ? 'text-up' : 'text-down'}`}>
              {fmtChange(a.change, a.unit)}
            </span>
            {a.window !== 'now' && <span className="text-faint">in {a.window}</span>}
          </div>
          {!compact && <p className="mt-1 text-xs leading-snug text-muted">{a.message}</p>}
        </div>
        <div className="shrink-0 text-right text-[11px] text-faint">
          <div className="num">{clockTime(a.time)}</div>
          <div>{timeAgo(a.time)}</div>
        </div>
      </button>
    </li>
  );
}

export default function AlertPanel({ className = '' }) {
  const { alerts, select, watchlist, setTab, sim } = useMarket();
  // Weather alerts open the event card while the event is still known; otherwise the country.
  const target = (a) => (a.eventId && sim.weatherLog.some((e) => e.id === a.eventId) ? { type: 'weather', id: a.eventId } : { type: 'country', id: a.iso3 });
  const [filter, setFilter] = useState('all');
  const [watchOnly, setWatchOnly] = useState(false);
  const [weatherOnly, setWeatherOnly] = useState(false);
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 15000);
    return () => clearInterval(id);
  }, []);

  const list = useMemo(() => alerts
    .filter((a) => filter === 'all' || a.severity === filter)
    .filter((a) => !watchOnly || watchlist.countries.includes(a.iso3))
    .filter((a) => !weatherOnly || a.weather)
    .slice(0, 60), [alerts, filter, watchOnly, weatherOnly, watchlist]);

  const counts = alerts.reduce((acc, a) => ({ ...acc, [a.severity]: (acc[a.severity] || 0) + 1 }), {});

  return (
    <Card
      title="Alert feed"
      subtitle="Threshold breaches, newest first"
      icon={BellRing}
      className={className}
      bodyClass="flex min-h-0 flex-col p-0"
      exportName="alert-feed"
      exportRows={() => list.map((a) => ({ time: new Date(a.time).toISOString(), severity: a.severity, location: a.location, metric: a.metric, change: a.change, unit: a.unit, window: a.window, why: a.message }))}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line/70 px-3 py-2" data-no-export="true">
        {[
          ['all', `All ${alerts.length}`],
          ['critical', `🔴 ${counts.critical || 0}`],
          ['warning', `🟠 ${counts.warning || 0}`],
          ['watch', `🟢 ${counts.watch || 0}`],
        ].map(([id, label]) => (
          <button key={id} type="button" className={`chip ${filter === id ? 'chip-on' : ''}`} onClick={() => setFilter(id)}>{label}</button>
        ))}
        <button type="button" className={`chip ml-auto ${weatherOnly ? 'chip-on' : ''}`} onClick={() => setWeatherOnly((w) => !w)} title="Only weather alerts">
          <CloudSun size={11} /> Weather
        </button>
        <button type="button" className={`chip ${watchOnly ? 'chip-on' : ''}`} onClick={() => setWatchOnly((w) => !w)} title="Only watched countries">
          <Star size={11} className={watchOnly ? 'fill-warn text-warn' : ''} /> Watched
        </button>
      </div>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 scroll-thin">
        {list.length === 0 && <Empty>No alerts match these filters.</Empty>}
        {list.map((a) => (
          <AlertRow key={a.id} a={a} onClick={() => { setTab('overview'); select(target(a)); }} />
        ))}
      </ul>
    </Card>
  );
}
