import { useEffect, useMemo, useState } from 'react';
import { Gauge, TrendingUp, TrendingDown, BellRing, CloudLightning, Ship, ChevronUp, ChevronDown } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { REGIONS } from '../data/countries';
import { aggregate, isoListFor, pctChange, sentimentScore } from '../engine/metrics';
import { Delta } from './ui';
import { assessImpact, eventStatus, eventLabel } from '../engine/weather';
import { ZONE_BY_ID } from '../data/weather';
import { KEY_LANES, NODE_BY_ID } from '../data/logistics';
import { laneStatus } from '../engine/routing';

const TONE = { accent: 'text-accent', up: 'text-up', down: 'text-down', warn: 'text-warn' };
const HIDE_KEY = 'gmp:summaryHidden';

/**
 * One slim cell of the summary strip: small label, one value line. The longer
 * explanation (`detail`) is in the tooltip and read out by screen readers.
 */
function Kpi({ icon: Icon, label, tone = 'accent', detail, onClick, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button', onClick } : {})}
      title={detail}
      className={`relative flex min-w-[9.5rem] shrink-0 snap-start flex-col justify-center gap-1 px-3.5 py-2.5 text-left lg:min-w-0 ${onClick ? 'transition-colors hover:bg-raised focus-visible:bg-raised' : ''}`}
    >
      <span className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
        <Icon size={12} className={TONE[tone]} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">{children}</span>
      {detail && <span className="sr-only">{detail}</span>}
    </Tag>
  );
}

function readHidden() { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } }

export default function KpiCards() {
  const { sim, cursorIdx, windowStart, range, activeAlerts, version, setRegion, setTab, setPlannerQuery, N } = useMarket();

  const data = useMemo(() => {
    const all = isoListFor('all');
    const score = sentimentScore(sim, cursorIdx, all);
    const prev = sentimentScore(sim, Math.max(0, cursorIdx - 7), all);
    const regions = REGIONS.map((r) => ({
      region: r,
      ret: aggregate(sim, isoListFor(r), (iso) => pctChange(sim.countries[iso].hist.stock, cursorIdx, cursorIdx - windowStart)),
    })).sort((a, b) => b.ret - a.ret);
    return { score, delta: score - prev, top: regions[0], bottom: regions[regions.length - 1] };
  }, [sim, cursorIdx, windowStart, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const risks = useMemo(() => {
    const T = sim.tick - (N - 1 - cursorIdx);
    const list = sim.weatherLog.filter((ev) => ['forecast', 'active'].includes(eventStatus(ev, T)) && assessImpact(ev).score !== 'Low');
    const rank = { Medium: 1, High: 2, Severe: 3 };
    const top = list.slice().sort((a, b) => rank[assessImpact(b).score] - rank[assessImpact(a).score])[0];
    return { count: list.length, severe: list.filter((ev) => rank[assessImpact(ev).score] >= 2).length, top };
  }, [sim, cursorIdx, N, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Planning 10 shipping lanes is the slowest part of this strip, so it runs only
  // when weather or disruptions change (or every 6 minutes), while the phone is idle.
  const laneSig = `${sim.weatherSeq}:${sim.disruptionSeq}:${Math.floor(sim.tick / 6)}`;
  const [lanes, setLanes] = useState(null);
  useEffect(() => {
    let off = false;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    const cancel = window.cancelIdleCallback || clearTimeout;
    // One lane per idle moment, so no single step is long enough to stall a tap.
    const st = [];
    let id;
    const next = () => {
      if (off) return;
      const l = KEY_LANES[st.length];
      st.push({ lane: l, ...laneStatus(sim, l) });
      if (st.length < KEY_LANES.length) { id = idle(next, { timeout: 3000 }); return; }
      const bad = st.filter((x) => x.status !== 'ok').sort((x, y) => (y.extra || 999) - (x.extra || 999));
      setLanes({ bad, total: st.length });
    };
    id = idle(next, { timeout: 3000 });
    return () => { off = true; cancel(id); };
  }, [sim, laneSig]);

  const counts = activeAlerts.reduce((a, x) => ({ ...a, [x.severity]: (a[x.severity] || 0) + 1 }), {});
  const mood = data.score >= 60 ? 'Bullish' : data.score >= 52 ? 'Positive' : data.score >= 45 ? 'Neutral' : data.score >= 38 ? 'Cautious' : 'Bearish';
  const moodTone = data.score >= 52 ? 'text-up' : data.score >= 45 ? 'text-muted' : 'text-down';

  const [hidden, setHidden] = useState(readHidden);
  const toggle = () => setHidden((h) => { try { localStorage.setItem(HIDE_KEY, h ? '0' : '1'); } catch { /* ignore */ } return !h; });
  const bad = lanes?.bad[0];
  const laneText = bad ? `${NODE_BY_ID[bad.lane.from].name.split(' (')[0]} → ${NODE_BY_ID[bad.lane.to].name.split(' (')[0]}: ${bad.status === 'rerouted' ? 'reroute' : bad.status}` : 'Key lanes running normally';

  if (hidden) {
    return (
      <div className="flex justify-end">
        <button type="button" className="chip" onClick={toggle} aria-expanded="false" aria-controls="summary-strip"><ChevronDown size={12} aria-hidden="true" /> Show summary</button>
      </div>
    );
  }
  return (
    <section id="summary-strip" aria-label="Summary" className="card flex overflow-hidden">
      <div className="flex min-w-0 flex-1 snap-x divide-x divide-line overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-6 lg:overflow-visible">
        <Kpi icon={Gauge} label="Sentiment" detail={`Global sentiment ${data.score.toFixed(0)} out of 100, ${mood}. 7-day change ${data.delta >= 0 ? '+' : ''}${data.delta.toFixed(1)} points.`}>
          <span className="num text-lg font-bold leading-none text-fg">{data.score.toFixed(0)}<span className="text-xs font-medium text-faint">/100</span></span>
          <span className={`text-xs font-semibold ${moodTone}`}>{mood}</span>
        </Kpi>
        <Kpi icon={TrendingUp} label="Top region" tone="up" onClick={() => setRegion(data.top.region)} detail={`Top gaining region over ${range.label}, benchmark indices. Click to filter to it.`}>
          <span className="truncate text-sm font-bold text-fg">{data.top.region}</span>
          <Delta value={data.top.ret} className="text-xs" />
        </Kpi>
        <Kpi icon={TrendingDown} label="Weakest region" tone="down" onClick={() => setRegion(data.bottom.region)} detail={`Top declining region over ${range.label}, benchmark indices. Click to filter to it.`}>
          <span className="truncate text-sm font-bold text-fg">{data.bottom.region}</span>
          <Delta value={data.bottom.ret} className="text-xs" />
        </Kpi>
        <Kpi icon={CloudLightning} label="Weather risks" tone="warn" onClick={() => setTab('weather')} detail={risks.top ? `Biggest: ${eventLabel(risks.top)} in ${ZONE_BY_ID[risks.top.zone].name}. Click to open Weather.` : 'No significant weather. Click to open Weather.'}>
          <span className="num text-lg font-bold leading-none text-fg">{risks.count}</span>
          <span className="text-xs text-muted">{risks.severe} serious</span>
        </Kpi>
        <Kpi
          icon={Ship}
          label="Route problems"
          tone={lanes?.bad.length ? 'down' : 'up'}
          onClick={() => { if (bad) setPlannerQuery({ from: bad.lane.from, to: bad.lane.to, mode: bad.lane.mode }); setTab('routes'); }}
          detail={lanes ? `${laneText}. Click to open the route planner.` : 'Checking key shipping lanes. Click to open the route planner.'}
        >
          <span className="num text-lg font-bold leading-none text-fg">{lanes ? lanes.bad.length : '…'}</span>
          <span className="text-xs text-muted">{lanes ? `of ${lanes.total} key lanes` : 'checking'}</span>
        </Kpi>
        <Kpi icon={BellRing} label="Alerts" tone="warn" onClick={() => setTab('alerts')} detail={`${counts.critical || 0} critical, ${counts.warning || 0} warning, ${counts.watch || 0} watch. Click to open alerts.`}>
          <span className="num text-lg font-bold leading-none text-fg">{activeAlerts.length}</span>
          <span className="flex gap-1.5 text-xs font-semibold" aria-hidden="true">
            <span className="text-down">● {counts.critical || 0}</span>
            <span className="text-warn">● {counts.warning || 0}</span>
            <span className="text-up">● {counts.watch || 0}</span>
          </span>
        </Kpi>
      </div>
      <button type="button" onClick={toggle} className="flex w-9 shrink-0 items-center justify-center border-l border-line text-faint hover:bg-raised hover:text-fg" aria-expanded="true" aria-controls="summary-strip" aria-label="Hide summary" title="Hide summary">
        <ChevronUp size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
