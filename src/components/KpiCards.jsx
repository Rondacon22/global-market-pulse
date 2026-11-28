import { useMemo } from 'react';
import { Gauge, TrendingUp, TrendingDown, BellRing } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { REGIONS } from '../data/countries';
import { aggregate, isoListFor, pctChange, sentimentScore } from '../engine/metrics';
import { Delta, Sparkline } from './ui';

function Kpi({ icon: Icon, label, tone = 'accent', children, foot }) {
  const toneCls = { accent: 'text-accent bg-accent/10 ring-accent/30', up: 'text-up bg-up/10 ring-up/30', down: 'text-down bg-down/10 ring-down/30', warn: 'text-warn bg-warn/10 ring-warn/30' }[tone];
  return (
    <div className="card flex h-full min-w-0 flex-col gap-2 p-3.5 sm:p-4 animate-fadeUp">
      <div className="flex items-center gap-2">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${toneCls}`}><Icon size={15} /></span>
        <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      </div>
      <div className="min-w-0">{children}</div>
      {foot && <div className="mt-auto truncate text-xs text-muted">{foot}</div>}
    </div>
  );
}

export default function KpiCards() {
  const { sim, cursorIdx, windowStart, range, activeAlerts, version, chart, setRegion, setTab } = useMarket();

  const data = useMemo(() => {
    const all = isoListFor('all');
    const score = sentimentScore(sim, cursorIdx, all);
    const prev = sentimentScore(sim, Math.max(0, cursorIdx - 7), all);
    const trail = [];
    const start = Math.max(windowStart, cursorIdx - 29);
    for (let i = start; i <= cursorIdx; i += 1) trail.push({ v: sentimentScore(sim, i, all) });
    const regions = REGIONS.map((r) => ({
      region: r,
      ret: aggregate(sim, isoListFor(r), (iso) => pctChange(sim.countries[iso].hist.stock, cursorIdx, cursorIdx - windowStart)),
    })).sort((a, b) => b.ret - a.ret);
    return { score, delta: score - prev, trail, top: regions[0], bottom: regions[regions.length - 1] };
  }, [sim, cursorIdx, windowStart, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = activeAlerts.reduce((a, x) => ({ ...a, [x.severity]: (a[x.severity] || 0) + 1 }), {});
  const mood = data.score >= 60 ? 'Bullish' : data.score >= 52 ? 'Positive' : data.score >= 45 ? 'Neutral' : data.score >= 38 ? 'Cautious' : 'Bearish';
  const moodTone = data.score >= 52 ? 'text-up' : data.score >= 45 ? 'text-muted' : 'text-down';

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Kpi icon={Gauge} label="Global sentiment" foot={<span>7-day change <Delta value={data.delta} unit=" pts" /></span>}>
        <div className="flex items-end gap-3">
          <div>
            <div className="num text-2xl font-bold leading-none text-fg sm:text-3xl">{data.score.toFixed(0)}<span className="text-sm font-medium text-faint">/100</span></div>
            <div className={`mt-1 text-xs font-semibold ${moodTone}`}>{mood}</div>
          </div>
          <div className="hidden h-10 flex-1 sm:block"><Sparkline data={data.trail} color={chart.accent} height={40} /></div>
        </div>
      </Kpi>
      <button type="button" className="h-full text-left" onClick={() => setRegion(data.top.region)} title="Filter to this region">
        <Kpi icon={TrendingUp} label="Top gaining region" tone="up" foot={`Benchmark indices · ${range.label} window`}>
          <div className="truncate text-lg font-bold text-fg sm:text-xl">{data.top.region}</div>
          <Delta value={data.top.ret} className="text-base" />
        </Kpi>
      </button>
      <button type="button" className="h-full text-left" onClick={() => setRegion(data.bottom.region)} title="Filter to this region">
        <Kpi icon={TrendingDown} label="Top declining region" tone="down" foot={`Benchmark indices · ${range.label} window`}>
          <div className="truncate text-lg font-bold text-fg sm:text-xl">{data.bottom.region}</div>
          <Delta value={data.bottom.ret} className="text-base" />
        </Kpi>
      </button>
      <button type="button" className="h-full text-left" onClick={() => setTab('alerts')} title="Open alerts">
        <Kpi icon={BellRing} label="Active alerts" tone="warn" foot="Click to open the alert centre">
          <div className="flex items-baseline gap-3">
            <span className="num text-2xl font-bold leading-none text-fg sm:text-3xl">{activeAlerts.length}</span>
            <span className="flex flex-wrap gap-1.5 text-xs font-semibold">
              <span className="text-down" title="Critical">🔴 {counts.critical || 0}</span>
              <span className="text-warn" title="Warning">🟠 {counts.warning || 0}</span>
              <span className="text-up" title="Watch">🟢 {counts.watch || 0}</span>
            </span>
          </div>
        </Kpi>
      </button>
    </div>
  );
}
