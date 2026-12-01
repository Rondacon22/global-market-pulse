import { useEffect, useState } from 'react';
import { Check, ChevronDown, PartyPopper, X, Compass } from 'lucide-react';
import { CHECKLIST } from './content';
import { useOnboarding, hideChecklist, setCelebrated, startTour, TOTAL } from './state';
import { useMarket } from '../store/MarketContext';

/** "Get started" card on the dashboard. Items tick themselves as the user does them. */
export default function Checklist() {
  const ob = useOnboarding();
  const { setTab, setAssistantOpen } = useMarket();
  const [open, setOpen] = useState(true);
  const done = CHECKLIST.items.filter((it) => ob.done[it.id]).length;
  const complete = done === TOTAL;

  // Celebrate once, then fold the card away by itself a little later.
  useEffect(() => {
    if (!complete || ob.celebrated) return undefined;
    const t = setTimeout(() => { setCelebrated(); hideChecklist(true); }, 12000);
    return () => clearTimeout(t);
  }, [complete, ob.celebrated]);

  if (ob.checklistHidden || ob.welcome === 'pending' || ob.tour === 'running') return null;

  if (complete) {
    return (
      <section className="card flex items-start gap-3 border-up/40 p-4" role="status" aria-label={CHECKLIST.title}>
        <PartyPopper size={22} className="mt-0.5 shrink-0 text-up" aria-hidden="true" />
        <div className="flex-1">
          <h2 className="font-semibold text-fg">{CHECKLIST.celebrateTitle}</h2>
          <p className="mt-0.5 text-sm text-muted">{CHECKLIST.celebrateText}</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => { setCelebrated(); hideChecklist(true); }} aria-label={CHECKLIST.hide}><X size={15} /></button>
      </section>
    );
  }

  const act = (it) => {
    if (it.id === 'ask') setAssistantOpen(true);
    else if (it.tab) setTab(it.tab);
  };

  return (
    <section className="card p-4" aria-labelledby="ob-check-title">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="ob-check-list" className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span id="ob-check-title" className="block font-semibold text-fg">{CHECKLIST.title}</span>
            <span className="block text-xs text-muted">{CHECKLIST.subtitle(done, TOTAL)}</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" className="icon-btn shrink-0" onClick={() => hideChecklist(true)} aria-label={CHECKLIST.hide} title={CHECKLIST.hide}><X size={15} /></button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label={CHECKLIST.title} aria-valuemin={0} aria-valuemax={TOTAL} aria-valuenow={done}>
        <div className="h-full rounded-full bg-up transition-all duration-500 motion-reduce:transition-none" style={{ width: `${(done / TOTAL) * 100}%` }} />
      </div>
      {open && (
        <div id="ob-check-list" className="mt-3">
          <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-5">
            {CHECKLIST.items.map((it) => {
              const ok = Boolean(ob.done[it.id]);
              return (
                <li key={it.id}>
                  <button type="button" onClick={() => act(it)} className={`flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-raised ${ok ? 'opacity-70' : ''}`}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${ok ? 'border-up bg-up text-white' : 'border-faint'}`} aria-hidden="true">{ok && <Check size={13} strokeWidth={3} />}</span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-medium ${ok ? 'text-muted line-through' : 'text-fg'}`}>{it.label}<span className="sr-only">{ok ? ' (done)' : ' (not done yet)'}</span></span>
                      {!ok && <span className="block text-xs text-muted">{it.hint}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {ob.tour !== 'done' && (
            <button type="button" className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-raised" onClick={() => { setTab('overview'); startTour(); }}>
              <Compass size={15} aria-hidden="true" /> {CHECKLIST.takeTour}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
