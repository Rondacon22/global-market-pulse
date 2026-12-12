import { lazy, Suspense } from 'react';
import { Info } from 'lucide-react';
import { PageHero } from '../ui';
import { Link } from '../router';
import { FinalCta } from './Home';

const InsightsLive = lazy(() => import('./InsightsLive'));

function Loading() {
  return (
    <div role="status" className="space-y-6" aria-label="Loading the live brief">
      <div className="h-64 animate-pulse rounded-3xl bg-navy/90" />
      <div className="grid grid-cols-12 gap-6">{[0, 1, 2].map((i) => <div key={i} className="col-span-12 h-72 animate-pulse rounded-2xl bg-mist md:col-span-4" />)}</div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export default function Insights() {
  return (
    <>
      <PageHero crumb="Insights" eyebrow="Live market brief" title="What’s moving right now." intro="Written from the live simulation every minute: the mood of the market, the biggest movers, alerts and weather risks. Every item links to the place in the dashboard where you can dig in.">
        <p className="mt-8 inline-flex items-start gap-2 rounded-lg bg-white px-4 py-3 text-sm text-slate ring-1 ring-stone">
          <Info size={16} className="mt-0.5 shrink-0 text-link" aria-hidden="true" /> <span>Simulated market moves around real World Bank and IMF figures. <Link to="/about#methodology" className="s-link font-medium">How it works</Link></span>
        </p>
      </PageHero>
      <section className="s-section bg-mist pt-12 sm:pt-16">
        <div className="s-container" data-site-tour="page">
          <Suspense fallback={<Loading />}><InsightsLive /></Suspense>
        </div>
      </section>
      <FinalCta title="Dig deeper in the dashboard." text="Every country, sector, storm and route in this brief is one click away." />
    </>
  );
}
