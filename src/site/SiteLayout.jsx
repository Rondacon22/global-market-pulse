import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Menu, X, ArrowRight, Github, Check, Compass } from 'lucide-react';
import { Link, usePath } from './router';
import { Logo, postServer } from './ui';
import { NAV } from './content';
import { APP_TABS } from './meta';
import SiteSearch from './SiteSearch';
import SiteGuide, { SiteHelpMenu } from '../onboarding/SiteGuide';
import { startSiteTour } from '../onboarding/state';
import { SITE_HELP_MENU } from '../onboarding/content';

const REPO = 'https://github.com/rondacon22/global-market-pulse';

function Header({ onSearch }) {
  const path = usePath();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuBtn = useRef(null);
  const panel = useRef(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return undefined;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => panel.current?.querySelector('a, button')?.focus());
    const key = (e) => {
      if (e.key === 'Escape') { setMenu(false); menuBtn.current?.focus(); }
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll('a, button');
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
  }, [menu]);

  const current = (to) => path === to || path.startsWith(`${to}/`);
  return (
    <header className={`sticky top-0 z-[1500] border-b bg-white/90 backdrop-blur-md transition-shadow ${scrolled ? 'border-stone shadow-[0_8px_24px_-16px_rgba(11,31,58,0.25)]' : 'border-transparent'}`}>
      <div className="s-container flex h-[72px] items-center gap-6">
        <Link to="/" className="shrink-0 rounded-xl" aria-label="Global Market Pulse, home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1" data-site-tour="nav">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link
                  to={n.to}
                  aria-current={current(n.to) ? 'page' : undefined}
                  className={`relative flex h-10 items-center rounded-lg px-4 text-[15px] font-medium transition-colors hover:bg-mist hover:text-ink ${current(n.to) ? 'text-ink after:absolute after:inset-x-4 after:-bottom-[15px] after:h-0.5 after:bg-navy' : 'text-slate'}`}
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <button type="button" data-site-tour="search" onClick={onSearch} className="flex h-10 items-center gap-2 rounded-lg border border-stone px-3 text-sm text-slate hover:border-[#94A3B8] hover:text-ink" aria-label="Search the site" aria-keyshortcuts="/ Control+K">
            <Search size={18} aria-hidden="true" />
            <span className="hidden xl:inline">Search</span>
            <kbd className="hidden rounded border border-stone px-1.5 text-xs font-sans text-slate xl:inline">/</kbd>
          </button>
          <SiteHelpMenu className="hidden sm:block" />
          <Link to="/app" data-site-tour="dashboard" className="s-btn s-btn-primary s-btn-sm hidden sm:inline-flex">
            Open dashboard <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <button
            ref={menuBtn}
            type="button"
            data-site-tour="menu"
            onClick={() => setMenu(true)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone text-ink lg:hidden"
            aria-label="Open menu"
            aria-expanded={menu}
            aria-controls="mobile-menu"
          >
            <Menu size={20} />
          </button>
        </div>
      </div>

      {/* Portalled: the header's backdrop blur would otherwise trap this fixed overlay inside it. */}
      {menu && createPortal(
        <div id="mobile-menu" ref={panel} role="dialog" aria-modal="true" aria-label="Menu" className="site-root on-dark fixed inset-0 z-[1600] flex flex-col overflow-y-auto bg-navy text-white lg:hidden">
          <div className="s-container flex h-[72px] shrink-0 items-center justify-between">
            <Link to="/" aria-label="Global Market Pulse, home" className="rounded-xl"><Logo dark /></Link>
            <button type="button" onClick={() => { setMenu(false); menuBtn.current?.focus(); }} className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/30" aria-label="Close menu">
              <X size={20} />
            </button>
          </div>
          <nav aria-label="Main" className="s-container flex-1 pb-8 pt-8">
            <ul className="space-y-2">
              {[{ to: '/', label: 'Home' }, ...NAV].map((n) => (
                <li key={n.to}>
                  <Link to={n.to} aria-current={path === n.to ? 'page' : undefined} className={`flex items-center justify-between border-b border-white/10 py-4 font-display text-[32px] font-semibold ${path === n.to ? 'text-sky' : 'text-white'}`}>
                    {n.label} <ArrowRight size={24} aria-hidden="true" className="text-white/40" />
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" data-site-tour="menu-tour" onClick={() => { setMenu(false); window.scrollTo({ top: 0 }); startSiteTour(); }} className="mt-6 flex h-12 w-full items-center gap-3 rounded-lg bg-white/5 px-4 text-left text-[15px] font-medium text-white ring-1 ring-white/10 hover:bg-white/10">
              <Compass size={18} className="text-sky" aria-hidden="true" /> {SITE_HELP_MENU.tour}
            </button>
            <div className="mt-8">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">Jump into the dashboard</p>
              <ul className="mt-4 grid grid-cols-2 gap-2">
                {APP_TABS.map((t) => (
                  <li key={t.id}><Link to={t.path} className="flex h-12 items-center rounded-lg bg-white/5 px-4 text-[15px] font-medium text-white ring-1 ring-white/10 hover:bg-white/10">{t.label}</Link></li>
                ))}
              </ul>
            </div>
          </nav>
          <div className="s-container shrink-0 pb-8">
            <Link to="/app" className="s-btn s-btn-accent w-full">Open dashboard <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>,
        document.body,
      )}
    </header>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [hp, setHp] = useState('');
  const [state, setState] = useState({ status: 'idle', error: '' });
  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setState({ status: 'error', error: 'Please enter a valid email address, like name@example.com.' }); return; }
    setState({ status: 'sending', error: '' });
    const r = await postServer('/api/newsletter', { email, website: hp });
    setState(r.ok ? { status: 'done', error: '' } : { status: 'error', error: r.error });
  };
  if (state.status === 'done') {
    return <p className="flex items-center gap-2 text-[15px] text-white" role="status"><Check size={18} className="text-sky" aria-hidden="true" /> Thanks, you’re on the list. We send one short email when something new ships.</p>;
  }
  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor="nl-email" className="block text-sm font-semibold text-white">Product updates by email</label>
      <p id="nl-help" className="mt-1 text-sm text-[#CBD5E1]">One short email when something new ships. Unsubscribe any time.</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          id="nl-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          aria-describedby={`nl-help${state.error ? ' nl-err' : ''}`}
          aria-invalid={state.status === 'error' ? 'true' : undefined}
          className="h-12 min-w-0 flex-1 rounded-lg border border-white/30 bg-white/5 px-4 text-white placeholder:text-[#94A3B8] focus:border-sky focus:outline-none focus:ring-2 focus:ring-sky/30"
        />
        <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <button type="submit" className="s-btn s-btn-accent" disabled={state.status === 'sending'}>{state.status === 'sending' ? 'Subscribing…' : 'Subscribe'}</button>
      </div>
      {state.error && <p id="nl-err" className="mt-2 text-sm text-[#FCA5A5]" role="alert">{state.error}</p>}
    </form>
  );
}

function Footer() {
  const cols = [
    { title: 'Product', links: [{ to: '/features', label: 'Features' }, { to: '/use-cases', label: 'Use cases' }, { to: '/insights', label: 'Live market brief' }, { to: '/app', label: 'Open dashboard' }] },
    { title: 'Dashboard', links: APP_TABS.map((t) => ({ to: t.path, label: t.label })) },
    { title: 'Company', links: [{ to: '/about', label: 'About' }, { to: '/about#methodology', label: 'Methodology' }, { to: '/help', label: 'Help and guides' }, { to: '/about#faq', label: 'FAQ' }, { to: '/contact', label: 'Contact' }, { to: '/privacy', label: 'Privacy' }, { to: '/terms', label: 'Terms' }] },
  ];
  return (
    <footer className="on-dark bg-navy text-white">
      <div className="s-container py-16 sm:py-20">
        <div className="grid grid-cols-12 gap-x-6 gap-y-12">
          <div className="col-span-12 lg:col-span-5">
            <Link to="/" className="inline-block rounded-xl" aria-label="Global Market Pulse, home"><Logo dark /></Link>
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-[#CBD5E1]">Live market, weather and logistics intelligence for 45 economies, in one free dashboard.</p>
            <div className="mt-8 max-w-md"><Newsletter /></div>
          </div>
          {cols.map((c) => (
            <nav key={c.title} aria-label={c.title} className="col-span-6 sm:col-span-4 lg:col-span-2 lg:first-of-type:col-start-7">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">{c.title}</h2>
              <ul className="mt-4 space-y-3">
                {c.links.map((l) => <li key={l.to}><Link to={l.to} className="text-[15px] text-[#E2E8F0] hover:text-white hover:underline">{l.label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-16 flex flex-col gap-4 border-t border-white/10 pt-8 text-sm text-[#94A3B8] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Global Market Pulse. Country figures: World Bank and IMF. Weather: Open-Meteo. Market moves are simulated. Not investment advice.</p>
          <a href={REPO} className="inline-flex items-center gap-2 text-[#E2E8F0] hover:text-white" rel="noopener">
            <Github size={16} aria-hidden="true" /> Source code on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}

export default function SiteLayout({ children }) {
  const [search, setSearch] = useState(false);
  const path = usePath();
  useEffect(() => {
    document.documentElement.classList.add('site');
    const key = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); setSearch(true); }
    };
    document.addEventListener('keydown', key);
    return () => { document.documentElement.classList.remove('site'); document.removeEventListener('keydown', key); };
  }, []);
  return (
    <div className="site-root flex min-h-full flex-col bg-white font-sans text-ink">
      <a href="#main" className="sr-only z-[3000] rounded-lg bg-navy px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <Header onSearch={() => setSearch(true)} />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
      <Footer />
      <SiteSearch open={search} onClose={() => setSearch(false)} />
      <SiteGuide />
    </div>
  );
}
