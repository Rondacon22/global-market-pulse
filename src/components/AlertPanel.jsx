import { TIPS, EMPTY } from '../onboarding/content';
import { useEffect, useMemo, useState } from 'react';
import { BellRing, Star, UserCog, CloudLightning, Route as RouteIcon } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { clockTime, timeAgo } from '../utils/format';
import { fmtChange } from '../engine/alertEngine';
import { Card, Empty, SeverityBadge } from './ui';

/** Flag for an alert's place (alerts for seas or untracked countries carry their own). */
export function alertFlag(a) {
  if (a.flag) return a.flag;
  const meta = COUNTRY_BY_ISO3[a.iso3];
  return meta ? flagEmoji(meta.iso2) : '🌐';
}

/** Category badge: Weather impact and Route disruption have their own icons. */
export function CategoryBadge({ a }) {
  if (a.category === 'weather') return <span className="badge bg-sky-500/10 text-sky-500 ring-1 ring-sky-500/30"><CloudLightning size={10} /> Weather impact</span>;
  if (a.category === 'route') return <span className="badge bg-violet-500/10 ring-1 ring-violet-500/30" style={{ color: 'color-mix(in srgb, #8b5cf6 55%, rgb(var(--fg)))' }}><RouteIcon size={10} /> Route disruption</span>;
  if (a.custom) return <span className="badge bg-accent/15 text-accent ring-1 ring-accent/30"><UserCog size={10} /> Custom</span>;
  return null;
}

export function AlertRow({ a, onClick, compact = false }) {
  const bar = { critical: 'bg-down', warning: 'bg-warn', watch: 'bg-up' }[a.severity];
  const positive = a.ruleId === 'stock_surge';
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="group relative flex w-full gap-3 overflow-hidden rounded-lg border border-line bg-raised/60 py-2.5 pl-4 pr-3 text-left transition-colors hover:border-accent/40 hover:bg-raised"
      >
        <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <SeverityBadge severity={a.severity} />
            <span className="truncate text-sm font-semibold text-fg">{alertFlag(a)} {a.location}</span>
            <CategoryBadge a={a} />
            {a.escalated && <span className="badge bg-down/10 text-down">↑ escalated</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="font-medium text-fg">{a.metric}</span>
            {!(a.category === 'route' && !a.change) && (
              <span className={`num font-bold ${a.custom ? 'text-fg' : positive ? 'text-up' : 'text-down'}`}>
                {a.ruleId === 'route' && a.change > 0 && /save/.test(a.message) ? `saves ${Math.round(a.change)} hrs` : fmtChange(a.change, a.unit)}
              </span>
            )}
            {a.window !== 'now' && <span className="text-faint">{a.window === 'tomorrow' ? 'from tomorrow' : `in ${a.window}`}</span>}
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
  const { alerts, watchlist, openAlert } = useMarket();
  const [filter, setFilter] = useState('all');
  const [watchOnly, setWatchOnly] = useState(false);
  const [category, setCategory] = useState('all');
  const [shown, setShown] = useState(20); // more on request: keeps the first paint light on phones
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 15000);
    return () => clearInterval(id);
  }, []);

  const list = useMemo(() => alerts
    .filter((a) => filter === 'all' || a.severity === filter)
    .filter((a) => !watchOnly || watchlist.countries.includes(a.iso3))
    .filter((a) => category === 'all' || a.category === category)
    .slice(0, 60), [alerts, filter, watchOnly, category, watchlist]);

  const counts = alerts.reduce((acc, a) => ({ ...acc, [a.severity]: (acc[a.severity] || 0) + 1 }), {});

  return (
    <Card
      title="Alert feed"
      info={TIPS.alertFeed}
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
        <button type="button" className={`chip ml-auto ${category === 'weather' ? 'chip-on' : ''}`} onClick={() => setCategory((c) => (c === 'weather' ? 'all' : 'weather'))} title="Only Weather impact alerts">
          <CloudLightning size={11} /> Weather
        </button>
        <button type="button" className={`chip ${category === 'route' ? 'chip-on' : ''}`} onClick={() => setCategory((c) => (c === 'route' ? 'all' : 'route'))} title="Only Route disruption alerts">
          <RouteIcon size={11} /> Routes
        </button>
        <button type="button" className={`chip ${watchOnly ? 'chip-on' : ''}`} onClick={() => setWatchOnly((w) => !w)} title="Only watched countries">
          <Star size={11} className={watchOnly ? 'fill-warn text-warn' : ''} /> Watched
        </button>
      </div>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 scroll-thin">
        {list.length === 0 && <Empty>{EMPTY.alertFeed}</Empty>}
        {list.slice(0, shown).map((a) => (
          <AlertRow key={a.id} a={a} onClick={() => openAlert(a)} />
        ))}
        {list.length > shown && (
          <li>
            <button type="button" className="w-full rounded-lg border border-line bg-raised/60 py-2 text-xs font-semibold text-muted hover:border-accent/40 hover:text-fg" onClick={() => setShown((n) => n + 20)}>
              Show more ({list.length - shown} older)
            </button>
          </li>
        )}
      </ul>
    </Card>
  );
}
