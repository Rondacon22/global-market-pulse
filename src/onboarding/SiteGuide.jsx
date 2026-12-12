import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Compass, BookOpen, MessageCircleQuestion, Mail, LayoutDashboard, X } from 'lucide-react';
import Tour from './Tour';
import { SITE_WELCOME, SITE_TOUR, SITE_PAGE_STEP, SITE_HELP_MENU } from './content';
import { useOnboarding, finishSiteWelcome, startSiteTour, setSiteTourStep, endSiteTour, startTour } from './state';
import { Link, navigate, usePath } from '../site/router';

// Pages where the welcome card would get in the way.
const QUIET = ['/inbox'];

/**
 * The website's first-visit help: a small "New here?" card (it never blocks
 * the page), then a short spotlight tour of the header and the current page.
 */
export default function SiteGuide() {
  const ob = useOnboarding();
  const path = usePath();
  const [show, setShow] = useState(false);

  // Let the page settle first so the card doesn't flash in during loading.
  useEffect(() => {
    if (ob.siteWelcome !== 'pending' || QUIET.includes(path)) { setShow(false); return undefined; }
    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, [ob.siteWelcome, path]);

  const page = SITE_PAGE_STEP[path];
  const steps = SITE_TOUR.filter((s) => s.target !== 'page' || page).map((s) => (s.target === 'page' ? { ...s, ...page } : s));

  return (
    <>
      {show && ob.siteTour !== 'running' && <WelcomeCard />}
      {ob.siteTour === 'running' && (
        <Tour key={path} skin="site" steps={steps} step={ob.siteTourStep} onStep={setSiteTourStep} onEnd={endSiteTour} />
      )}
    </>
  );
}

function WelcomeCard() {
  // Esc closes the card (only while focus is inside it, so it never steals Esc from the page).
  const onKey = (e) => { if (e.key === 'Escape') finishSiteWelcome(false); };
  return (
    <section
      role="region"
      aria-label={SITE_WELCOME.label}
      onKeyDown={onKey}
      className="fixed inset-x-3 bottom-3 z-[1400] rounded-2xl border border-stone bg-white p-5 text-ink shadow-[0_24px_48px_-16px_rgba(11,31,58,0.35)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[380px]"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-sky" aria-hidden="true"><Compass size={20} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-ink">{SITE_WELCOME.title}</h2>
          <p className="mt-1 text-sm text-slate">{SITE_WELCOME.text}</p>
        </div>
        <button type="button" onClick={() => finishSiteWelcome(false)} className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate hover:text-ink" aria-label={SITE_WELCOME.close}><X size={18} /></button>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" className="s-btn s-btn-primary s-btn-sm flex-1" onClick={() => { window.scrollTo({ top: 0 }); finishSiteWelcome(true); }}>{SITE_WELCOME.start}</button>
        <button type="button" className="s-btn s-btn-ghost s-btn-sm flex-1" onClick={() => finishSiteWelcome(false)}>{SITE_WELCOME.later}</button>
      </div>
    </section>
  );
}

/** "?" button in the website header: tours, guides, FAQ, contact. */
export function SiteHelpMenu({ className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    requestAnimationFrame(() => ref.current?.querySelector('[role=menu] a, [role=menu] button')?.focus());
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => {
      if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = [...ref.current.querySelectorAll('[role=menuitem]')];
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  const close = () => setOpen(false);
  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] text-ink hover:bg-mist focus:bg-mist focus:outline-none';
  const icon = 'shrink-0 text-link';
  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        type="button"
        data-site-tour="site-help"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone text-slate hover:border-[#94A3B8] hover:text-ink"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={SITE_HELP_MENU.button}
        title={SITE_HELP_MENU.button}
      >
        <HelpCircle size={18} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label={SITE_HELP_MENU.button} className="absolute right-0 z-[1600] mt-2 w-64 rounded-xl border border-stone bg-white p-1.5 shadow-[0_24px_48px_-16px_rgba(11,31,58,0.35)]">
          <button role="menuitem" type="button" className={item} onClick={() => { close(); window.scrollTo({ top: 0 }); startSiteTour(); }}><Compass size={18} className={icon} aria-hidden="true" />{SITE_HELP_MENU.tour}</button>
          <button role="menuitem" type="button" className={item} onClick={() => { close(); startTour(); navigate('/app'); }}><LayoutDashboard size={18} className={icon} aria-hidden="true" />{SITE_HELP_MENU.appTour}</button>
          <Link role="menuitem" to="/help" className={item} onClick={close}><BookOpen size={18} className={icon} aria-hidden="true" />{SITE_HELP_MENU.guides}</Link>
          <Link role="menuitem" to="/help#faq" className={item} onClick={close}><MessageCircleQuestion size={18} className={icon} aria-hidden="true" />{SITE_HELP_MENU.faq}</Link>
          <Link role="menuitem" to="/contact" className={item} onClick={close}><Mail size={18} className={icon} aria-hidden="true" />{SITE_HELP_MENU.contact}</Link>
        </div>
      )}
    </div>
  );
}
