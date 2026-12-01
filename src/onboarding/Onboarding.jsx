import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Compass, BookOpen, ListChecks, Sparkles } from 'lucide-react';
import Welcome from './Welcome';
import Tour from './Tour';
import { HELP_MENU } from './content';
import { useOnboarding, markDone, startTour, showWelcome, hideChecklist } from './state';
import { useMarket } from '../store/MarketContext';
import { Link } from '../site/router';

/**
 * Runs the dashboard's first-visit experience: welcome screens → tour, and
 * ticks checklist items by watching what the user does.
 */
export default function Onboarding() {
  const ob = useOnboarding();
  const { selection, watchlist, notifyPrefs, tab, plannerQuery, setTab, select, setAssistantOpen } = useMarket();

  // Auto-tick checklist items.
  useEffect(() => { if (selection?.type === 'country' || selection?.type === 'city') markDone('country'); }, [selection]);
  // The watchlist starts with a few example countries, so only a newly starred one counts.
  const firstWatch = useRef(watchlist.countries);
  useEffect(() => {
    if (watchlist.countries.some((iso) => !firstWatch.current.includes(iso))) markDone('watch');
  }, [watchlist.countries]);
  useEffect(() => { if (notifyPrefs.enabled) markDone('alerts'); }, [notifyPrefs.enabled]);
  const firstPlan = useRef(plannerQuery);
  useEffect(() => {
    // Opening Routes shows a plan; picking other places also counts.
    if (tab === 'routes' || plannerQuery !== firstPlan.current) markDone('route');
  }, [tab, plannerQuery]);
  useEffect(() => {
    const onAsk = () => markDone('ask');
    window.addEventListener('gmp:assistant-asked', onAsk);
    return () => window.removeEventListener('gmp:assistant-asked', onAsk);
  }, []);

  return (
    <>
      {ob.welcome === 'pending' && <Welcome />}
      {ob.welcome !== 'pending' && ob.tour === 'running' && (
        <Tour
          step={ob.tourStep}
          // The tour points at the map, so start from the Live map tab with panels closed.
          onBeforeStart={() => { if (tab !== 'overview') setTab('overview'); select(null); setAssistantOpen(false); }}
        />
      )}
    </>
  );
}

/** "?" menu in the dashboard header: replay tour, welcome, checklist, help page. */
export function HelpMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { setTab } = useMarket();
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-fg hover:bg-raised';
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="icon-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={HELP_MENU.button} title={HELP_MENU.button}>
        <HelpCircle size={15} />
      </button>
      {open && (
        <div className="absolute right-0 z-[1300] mt-2 w-60 rounded-xl border border-line bg-panel p-1.5 shadow-2xl">
          <button type="button" className={item} onClick={() => { setOpen(false); setTab('overview'); startTour(); }}><Compass size={15} className="text-accent" aria-hidden="true" />{HELP_MENU.replay}</button>
          <button type="button" className={item} onClick={() => { setOpen(false); showWelcome(); }}><Sparkles size={15} className="text-accent" aria-hidden="true" />{HELP_MENU.welcome}</button>
          <button type="button" className={item} onClick={() => { setOpen(false); hideChecklist(false); window.scrollTo({ top: 0 }); }}><ListChecks size={15} className="text-accent" aria-hidden="true" />{HELP_MENU.checklist}</button>
          <Link to="/help" className={item} onClick={() => setOpen(false)}><BookOpen size={15} className="text-accent" aria-hidden="true" />{HELP_MENU.guides}</Link>
        </div>
      )}
    </div>
  );
}
