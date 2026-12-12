import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { TOUR } from './content';
import { setTourStep, endTour } from './state';

/** A target counts only if it's actually visible (not display:none on this screen size). */
function findTarget(name, attr = 'data-tour') {
  const el = [...document.querySelectorAll(`[${attr}="${name}"]`)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  return el || null;
}

/**
 * Spotlight tour over the real dashboard. Each step highlights a [data-tour]
 * element with a tooltip beside it. Steps whose element isn't on screen are
 * skipped, so the same tour works on phones and desktops.
 */
const SKINS = {
  app: {
    box: 'border border-line bg-panel text-fg', eyebrow: 'text-accent', close: 'text-muted hover:text-fg', title: 'text-fg', text: 'text-muted',
    track: 'bg-raised', bar: 'bg-accent', ring: 'ring-accent', skip: 'text-muted hover:text-fg', back: 'btn h-10', next: 'btn btn-primary h-10',
  },
  site: {
    box: 'border border-stone bg-white text-ink', eyebrow: 'text-link', close: 'text-slate hover:text-ink', title: 'text-ink', text: 'text-slate',
    track: 'bg-stone', bar: 'bg-link', ring: 'ring-sky', skip: 'text-slate hover:text-ink', back: 's-btn s-btn-ghost s-btn-sm', next: 's-btn s-btn-primary s-btn-sm',
  },
};

/**
 * `steps`, `onStep` and `onEnd` default to the dashboard tour; the website
 * passes its own, with the `site` skin.
 */
export default function Tour({ step, onBeforeStart, steps: allSteps = TOUR.steps, onStep = setTourStep, onEnd = endTour, skin = 'app' }) {
  const k = SKINS[skin];
  const attr = skin === 'site' ? 'data-site-tour' : 'data-tour';
  // Which steps have a visible target. Worked out after the dashboard has drawn
  // (the map loads a moment later), retrying briefly.
  const [steps, setSteps] = useState(null);
  useEffect(() => {
    let tries = 0;
    let t;
    const check = () => {
      const found = allSteps.filter((x) => findTarget(x.target, attr));
      if (found.length === allSteps.length || tries++ > 10) setSteps(found);
      else t = setTimeout(check, 200);
    };
    t = setTimeout(check, 150);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (steps && steps.length === 0) onEnd('done'); }, [steps]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rect, setRect] = useState(null);
  const tip = useRef(null);
  const [tipPos, setTipPos] = useState({ top: 0, left: 0, place: 'below' });
  const i = steps ? Math.min(step, Math.max(0, steps.length - 1)) : 0;
  const s = steps?.[i];

  useEffect(() => { onBeforeStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const measure = useCallback(() => {
    if (!s) return;
    const el = findTarget(s.target, attr);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [s, attr]);

  // Bring the target into view, then keep the spotlight on it as things move.
  useLayoutEffect(() => {
    if (!s) return undefined;
    const el = findTarget(s.target, attr);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    measure();
    const t = setTimeout(measure, 400);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [s, measure]);

  // Place the tooltip below the target, or above if there's no room; keep it on screen.
  useLayoutEffect(() => {
    if (!rect || !tip.current) return;
    const pad = 12;
    const w = tip.current.offsetWidth;
    const h = tip.current.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bigTarget = rect.height > vh * 0.5;
    let place = rect.top + rect.height + pad + h < vh ? 'below' : rect.top - pad - h > 0 ? 'above' : 'inside';
    if (bigTarget) place = 'inside';
    const top = place === 'below' ? rect.top + rect.height + pad : place === 'above' ? rect.top - pad - h : Math.min(vh - h - pad, Math.max(pad, rect.top + pad));
    const left = Math.min(vw - w - pad, Math.max(pad, rect.left + rect.width / 2 - w / 2));
    setTipPos({ top, left, place });
  }, [rect, i]);

  // Move focus to the tooltip on every step so screen readers read it.
  useEffect(() => { tip.current?.focus(); }, [i, steps]);
  // Esc skips the tour wherever focus is.
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onEnd('skipped'); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return null;
  const go = (d) => {
    const next = i + d;
    if (next >= steps.length) onEnd('done');
    else onStep(Math.max(0, next));
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft' && i > 0) go(-1);
    else if (e.key === 'Tab') {
      const f = tip.current.querySelectorAll('button');
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };

  const pad = 6;
  return (
    <div className="fixed inset-0 z-[2400]" onKeyDown={onKey}>
      {/* Dimmed page with a cut-out around the target; clicks on the dimmed area are blocked. */}
      {rect && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed rounded-xl ring-2 ${k.ring} transition-all duration-300 motion-reduce:transition-none`}
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px rgba(3, 8, 20, 0.62)' }}
        />
      )}
      <div
        ref={tip}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className={`fixed w-[min(340px,calc(100vw-24px))] rounded-xl p-4 shadow-2xl outline-none ${k.box}`}
        style={{ top: tipPos.top, left: tipPos.left }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className={`text-xs font-semibold uppercase tracking-wider ${k.eyebrow}`} aria-live="polite">{TOUR.stepOf(i + 1, steps.length)}</p>
          <button type="button" onClick={() => onEnd('skipped')} className={`-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-lg ${k.close}`} aria-label={TOUR.skip}><X size={16} /></button>
        </div>
        <h2 id="tour-title" className={`mt-1 text-base font-bold ${k.title}`}>{s.title}</h2>
        <p id="tour-text" className={`mt-1 text-sm leading-relaxed ${k.text}`}>{s.text}</p>
        <div className={`mt-3 h-1 overflow-hidden rounded-full ${k.track}`} aria-hidden="true">
          <div className={`h-full transition-all ${k.bar} motion-reduce:transition-none`} style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={() => onEnd('skipped')} className={`h-10 rounded-lg px-2 text-sm font-semibold ${k.skip}`}>{TOUR.skip}</button>
          <div className="flex gap-2">
            {i > 0 && <button type="button" className={k.back} onClick={() => go(-1)}>{TOUR.back}</button>}
            <button type="button" className={k.next} onClick={() => go(1)}>{i === steps.length - 1 ? TOUR.done : TOUR.next}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
