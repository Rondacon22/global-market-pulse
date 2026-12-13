import { lazy, Suspense, useEffect } from 'react';
import { usePath, applyMeta, navigate, scrollToHash, Link } from './site/router';
import SiteLayout from './site/SiteLayout';
import Home from './site/pages/Home';
import Features from './site/pages/Features';
import UseCases from './site/pages/UseCases';
import Insights from './site/pages/Insights';
import About from './site/pages/About';
import Contact from './site/pages/Contact';
import Help from './site/pages/Help';
import { Privacy, Terms } from './site/pages/Legal';
import { PageHero } from './site/ui';
import { WelcomeGate } from './onboarding/Welcome';
import ErrorBoundary from './ErrorBoundary';

// The dashboard (maps, charts, simulator) and the private inbox load only when opened.
// The site pages are small, so they ship together and switch without layout shift.
const Dashboard = lazy(() => import('./App'));
const Inbox = lazy(() => import('./site/pages/Inbox'));

const PAGES = { '/': Home, '/features': Features, '/use-cases': UseCases, '/insights': Insights, '/about': About, '/contact': Contact, '/help': Help, '/privacy': Privacy, '/terms': Terms, '/inbox': Inbox };

function NotFound() {
  return (
    <PageHero crumb="Page not found" eyebrow="404" title="We couldn’t find that page." intro="It may have moved. Try the dashboard, or search with the button at the top.">
      <div className="mt-10 flex flex-wrap gap-4">
        <Link to="/app" className="s-btn s-btn-primary">Open the dashboard</Link>
        <Link to="/" className="s-btn s-btn-ghost">Go to the homepage</Link>
      </div>
    </PageHero>
  );
}

function DashboardLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page text-muted" role="status">
      <span className="live-dot" aria-hidden="true" />
      <span className="text-sm font-medium">Loading the live dashboard…</span>
    </div>
  );
}

const OLD_HASHES = /^#(country-[A-Za-z]{3}|alerts|routes|weather|sectors|demographics|compare)$/;

export default function Root() {
  const path = usePath();
  const isApp = path === '/app' || path.startsWith('/app/');

  // Links from before the site had pages (/#alerts, /#country-PAK) now live in the dashboard.
  useEffect(() => {
    if (path === '/' && OLD_HASHES.test(window.location.hash)) navigate(`/app${window.location.hash}`, { replace: true, scroll: false });
  }, [path]);

  useEffect(() => { applyMeta(path); }, [path]);
  useEffect(() => { if (!isApp && window.location.hash) scrollToHash(window.location.hash); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (isApp) {
    return (
      <>
        <ErrorBoundary><Suspense fallback={<DashboardLoading />}><Dashboard /></Suspense></ErrorBoundary>
        <WelcomeGate />
      </>
    );
  }
  const Page = PAGES[path] || NotFound;
  return (
    <SiteLayout>
      <ErrorBoundary key={path}>
        <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
          <Page />
        </Suspense>
      </ErrorBoundary>
    </SiteLayout>
  );
}
