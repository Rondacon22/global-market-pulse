import { useMemo, useState } from 'react';
import { Layers, Flame as FlameIcon, Star, Cpu, Zap, ShoppingBag, ShoppingCart, HeartPulse, Building2, Landmark, Wheat } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { SECTORS } from '../data/sectors';
import { REGIONS, COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { METRICS, aggregate, demandIndex, isoListFor, metricValue, formatMetric } from '../engine/metrics';
import { dayLabel } from '../utils/format';
import { Card, Delta, Segmented, Sparkline } from './ui';

/* Sector tracker and Trending now: shown on the Live map tab, so kept free of the chart library. */
export const Icons = { Cpu, Zap, ShoppingBag, ShoppingCart, HeartPulse, Building2, Landmark, Wheat };

/** Downsample indices across [start, end] to at most `n` points. */
export function sampleIdx(start, end, n = 60) {
  const len = end - start + 1;
  const step = Math.max(1, Math.floor(len / n));
  const out = [];
  for (let i = start; i <= end; i += step) out.push(i);
  if (out[out.length - 1] !== end) out.push(end);
  return out;
}

export function SectorTracker({ compact = false }) {
  const { sim, cursorIdx, windowStart, region, range, chart, version, watchlist, toggleWatch, sector, setSector, setMetric } = useMarket();
  const rows = useMemo(() => {
    const isos = isoListFor(region);
    const idxs = sampleIdx(windowStart, cursorIdx, 40);
    return SECTORS.map((s) => {
      const at = (i) => aggregate(sim, isos, (iso) => sim.countries[iso].sectorHist[s.id][i]);
      const now = at(cursorIdx);
      const start = at(windowStart);
      const demand = aggregate(sim, isos, (iso) => demandIndex(sim.countries[iso], cursorIdx, s.id));
      return { ...s, now, change: now - start, demand, spark: idxs.map((i) => ({ v: at(i) })) };
    });
  }, [sim, cursorIdx, windowStart, region, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card
      title="Sector tracker"
      subtitle={`${region === 'all' ? 'Global' : region} · GDP-weighted growth · change over ${range.label}`}
      icon={Layers}
      exportName="sector-tracker"
      exportRows={() => rows.map((r) => ({ sector: r.name, growth_pct: r.now, change_pp: r.change, demand_index: r.demand }))}
      bodyClass="p-2"
    >
      <ul className={`grid gap-1 ${compact ? 'grid-cols-1' : 'grid-cols-1 2xl:grid-cols-2'}`}>
        {rows.map((r) => {
          const I = Icons[r.icon] || Layers;
          const up = r.change >= 0;
          const watched = watchlist.sectors.includes(r.id);
          return (
            <li key={r.id}>
              <div className={`group flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-raised ${sector === r.id ? 'bg-accent/10 ring-1 ring-accent/40' : ''}`}>
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => { setSector(r.id); setMetric('demand'); }} title={`Show ${r.name} demand on the map`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${up ? 'bg-up/10 text-up' : 'bg-down/10 text-down'}`}><I size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{r.name}</span>
                    <span className="num block text-[11px] text-muted">{r.now.toFixed(1)}% growth · demand {r.demand.toFixed(0)}</span>
                  </span>
                  <span className="hidden h-8 w-24 shrink-0 sm:block"><Sparkline data={r.spark} color={up ? chart.up : chart.down} height={32} /></span>
                  <Delta value={r.change} unit="pp" className="w-16 shrink-0 justify-end text-sm" />
                </button>
                <button type="button" onClick={() => toggleWatch('sectors', r.id)} className={`shrink-0 ${watched ? 'text-warn' : 'text-faint opacity-60 group-hover:opacity-100'}`} aria-label={`${watched ? 'Unwatch' : 'Watch'} ${r.name}`}>
                  <Star size={14} className={watched ? 'fill-warn' : ''} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function TrendingNow({ limit = 8 }) {
  const { sim, region, chart, version } = useMarket();
  const [type, setType] = useState('all');
  const items = useMemo(() => Object.values(sim.trending)
    .filter((t) => (region === 'all' || t.meta.region === region) && (type === 'all' || t.meta.type === type))
    .map((t) => {
      const h = t.hist;
      const now = h[h.length - 1];
      const wk = h[h.length - 8];
      return { ...t.meta, now, change: now - wk, spark: h.slice(-30).map((v) => ({ v })) };
    })
    .sort((a, b) => b.now - a.now)
    .slice(0, limit), [sim, region, type, limit, version]);

  const typeTone = { Product: 'text-accent bg-accent/10', Industry: 'text-warn bg-warn/10', Behaviour: 'text-up bg-up/10' };

  return (
    <Card
      title="Trending now"
      subtitle={`Fastest-rising ${type === 'all' ? 'products, industries & behaviours' : type === 'Industry' ? 'industries' : `${type.toLowerCase()}s`} · ${region === 'all' ? 'all regions' : region}`}
      icon={FlameIcon}
      exportName="trending-now"
      exportRows={() => items.map((i) => ({ name: i.name, type: i.type, region: i.region, momentum_pct: i.now, change_7d_pp: i.change }))}
      bodyClass="p-2"
    >
      <div className="px-2 pb-2" data-no-export="true">
        <Segmented options={[{ id: 'all', label: 'All' }, { id: 'Product', label: 'Products' }, { id: 'Industry', label: 'Industries' }, { id: 'Behaviour', label: 'Behaviours' }]} value={type} onChange={setType} />
      </div>
      <ol className="space-y-1">
        {items.map((it, i) => (
          <li key={it.id} className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-raised">
            <span className="num w-5 shrink-0 text-center text-xs font-bold text-faint">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-fg">{it.name}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className={`rounded px-1.5 py-px font-semibold ${typeTone[it.type]}`}>{it.type}</span>
                <span className="truncate">{it.region}</span>
              </div>
            </div>
            <span className="hidden h-7 w-16 shrink-0 sm:block"><Sparkline data={it.spark} color={it.change >= 0 ? chart.up : chart.down} height={28} /></span>
            <div className="w-20 shrink-0 text-right">
              <div className="num text-sm font-bold text-fg">+{Math.max(0, it.now).toFixed(0)}%</div>
              <Delta value={it.change} unit="" digits={1} className="text-[11px]" />
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="p-4 text-center text-sm text-muted">No trends tracked for this filter.</li>}
      </ol>
      <p className="px-2.5 pb-1 pt-2 text-[10px] text-faint">Momentum = YoY growth in search & sales interest (simulated). Change vs 7 sessions ago.</p>
    </Card>
  );
}

// Fixed colour per region (colour follows the entity). Oceania folds into neutral.
