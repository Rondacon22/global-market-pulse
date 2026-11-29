import { useMemo } from 'react';
import { TrendingUp, TrendingDown, CloudSun, BellRing, ArrowRight, Package } from 'lucide-react';
import { MarketProvider, useMarket } from '../../store/MarketContext';
import { makeToolHandlers } from '../../assistant/tools';
import { COUNTRIES } from '../../data/countries';
import { Link } from '../router';

const ISO = Object.fromEntries(COUNTRIES.map((c) => [c.name, c.iso3]));
const SEV = { critical: ['Critical', 'bg-[#FEE2E2] text-[#991B1B]'], warning: ['Warning', 'bg-[#FEF3C7] text-[#92400E]'], watch: ['Watch', 'bg-[#DCFCE7] text-[#166534]'] };
const IMPACT = { Severe: 'bg-[#FEE2E2] text-[#991B1B]', High: 'bg-[#FEF3C7] text-[#92400E]', Medium: 'bg-[#E0F2FE] text-[#075985]', Low: 'bg-mist text-slate' };
const pct = (v, unit = '%') => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}${unit}`;

function Card({ title, icon: Icon, to, link, children, className = '' }) {
  return (
    <section className={`flex flex-col rounded-2xl bg-white p-6 ring-1 ring-stone sm:p-8 ${className}`} aria-label={title}>
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Icon size={20} className="text-link" aria-hidden="true" /> {title}</h2>
      <div className="mt-6 flex-1">{children}</div>
      {to && <Link to={to} className="mt-6 inline-flex items-center gap-2 text-[15px] font-semibold text-link hover:underline">{link} <ArrowRight size={16} aria-hidden="true" /></Link>}
    </section>
  );
}

function Movers({ rows, up }) {
  return (
    <ul className="divide-y divide-stone">
      {rows.map((r) => (
        <li key={r.country}>
          <Link to={`/app#country-${ISO[r.country]}`} className="flex items-center justify-between py-3 hover:bg-mist">
            <span className="text-ink">{r.country}</span>
            <span className={`num flex items-center gap-1 font-semibold ${r.stock_return_pct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
              {r.stock_return_pct >= 0 ? <TrendingUp size={16} aria-hidden="true" /> : <TrendingDown size={16} aria-hidden="true" />}
              <span className="sr-only">{up ? 'up' : 'down'}</span>{pct(r.stock_return_pct)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Brief() {
  const market = useMarket();
  const h = useMemo(() => makeToolHandlers(() => market), [market]);
  const m = h.get_market_overview({ region: 'all' });
  const alerts = h.get_alerts({ limit: 6 });
  const weather = h.get_weather({}).events.slice(0, 4);
  const commodities = h.get_commodities().commodities.slice().sort((a, b) => Math.abs(b.change_7d_pct) - Math.abs(a.change_7d_pct)).slice(0, 5);
  const best = m.regions_best_to_worst[0];
  const worst = m.regions_best_to_worst[m.regions_best_to_worst.length - 1];
  const topSector = m.sectors[0];
  const mood = m.sentiment_0_100 >= 60 ? 'upbeat' : m.sentiment_0_100 >= 45 ? 'mixed' : 'cautious';
  const updated = new Date(market.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <div className="rounded-3xl bg-navy p-8 text-white sm:p-12">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#CBD5E1]"><span className="live-dot" aria-hidden="true" /> {market.syncStatus === 'synced' ? 'Live' : 'Simulated on this device'} · updated {updated} · {m.window}</p>
        <p className="mt-6 max-w-4xl font-display text-[28px] font-semibold leading-snug sm:text-[36px]" aria-live="polite">
          Global sentiment is {mood} at {m.sentiment_0_100}/100. {best.region} leads ({pct(best.stock_return_pct)}) and {worst.region} lags ({pct(worst.stock_return_pct)}). {topSector.sector} is the fastest-growing sector at {topSector.growth_pct.toFixed(1)}%.
        </p>
        <p className="mt-6 text-[#CBD5E1]">{alerts.active_now} active alert{alerts.active_now === 1 ? '' : 's'} and {weather.length} weather risk{weather.length === 1 ? '' : 's'} on the radar.</p>
      </div>

      <div className="mt-6 grid grid-cols-12 gap-6">
        <Card title="Top movers" icon={TrendingUp} to="/app" link="See them on the live map" className="col-span-12 md:col-span-6 lg:col-span-4"><Movers rows={m.top_countries} up /></Card>
        <Card title="Biggest decliners" icon={TrendingDown} to="/app/compare" link="Compare countries" className="col-span-12 md:col-span-6 lg:col-span-4"><Movers rows={m.bottom_countries} /></Card>
        <Card title="Commodities, 7 days" icon={Package} to="/app/weather" link="Open the commodity board" className="col-span-12 lg:col-span-4">
          <ul className="divide-y divide-stone">
            {commodities.map((c) => (
              <li key={c.name} className="flex items-center justify-between py-3">
                <span className="text-ink">{c.name}</span>
                <span className={`num font-semibold ${c.change_7d_pct >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>{pct(c.change_7d_pct)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Latest alerts" icon={BellRing} to="/app/alerts" link="All alerts" className="col-span-12 lg:col-span-7">
          {alerts.alerts.length === 0 ? <p className="s-body">No alerts right now.</p> : (
            <ul className="space-y-4">
              {alerts.alerts.map((a, i) => (
                <li key={i} className="flex gap-4">
                  <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${SEV[a.severity]?.[1]}`}>{SEV[a.severity]?.[0]}</span>
                  <div className="min-w-0"><div className="font-semibold text-ink">{a.place} · {a.what}</div><div className="text-sm text-slate">{a.why}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Weather risks" icon={CloudSun} to="/app/weather" link="Open Weather" className="col-span-12 lg:col-span-5">
          {weather.length === 0 ? <p className="s-body">No significant weather events in the forecast.</p> : (
            <ul className="space-y-4">
              {weather.map((w) => (
                <li key={w.id}>
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{w.event}, {w.place}</span><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${IMPACT[w.impact]}`}>{w.impact}</span></div>
                  <div className="text-sm text-slate">{w.status === 'active' ? 'Happening now' : `Expected ${w.starts}`} · {w.effects.slice(0, 2).join(' · ')}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** Live brief. Loads the simulation (shared with the dashboard chunk). */
export default function InsightsLive() {
  return (
    <MarketProvider>
      <Brief />
    </MarketProvider>
  );
}
