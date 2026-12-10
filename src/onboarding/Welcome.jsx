import { useEffect, useRef, useState } from 'react';
import { Map as MapIcon, BellRing, CloudSun, Route as RouteIcon, Sparkles, X } from 'lucide-react';
import { WELCOME } from './content';
import { finishWelcome, useOnboarding } from './state';

/** Simple illustrations: brand icons on layered rings (no image downloads). */
function Art({ kind }) {
  const icons = { map: [MapIcon], alert: [BellRing], weather: [CloudSun, RouteIcon], ask: [Sparkles] }[kind];
  return (
    <div className="relative mx-auto flex h-40 w-40 items-center justify-center" aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-accent/10" />
      <span className="absolute inset-5 rounded-full bg-accent/15" />
      <span className="absolute inset-10 rounded-full bg-accent/25" />
      <span className="relative flex items-center gap-1 text-accent">
        {icons.map((I, i) => <I key={i} size={icons.length > 1 ? 34 : 48} strokeWidth={1.8} />)}
      </span>
      {kind === 'alert' && <span className="absolute right-6 top-6 h-4 w-4 rounded-full bg-down ring-4 ring-panel" />}
      {kind === 'map' && <span className="live-dot absolute bottom-8 right-9" />}
    </div>
  );
}

/** First-visit welcome: 4 swipeable screens. Full-screen on phones, a dialog on wider screens. */
export default function Welcome() {
  const [i, setI] = useState(0);
  const box = useRef(null);
  const touch = useRef(null);
  const n = WELCOME.slides.length;
  const last = i === n - 1;
  const slide = WELCOME.slides[i];

  useEffect(() => {
    const prev = document.activeElement;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => box.current?.querySelector('[data-autofocus]')?.focus());
    return () => { document.body.style.overflow = ''; prev?.focus?.(); };
  }, []);

  const go = (d) => setI((x) => Math.max(0, Math.min(n - 1, x + d)));
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); finishWelcome(false); }
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Tab') {
      const f = [...box.current.querySelectorAll('button')].filter((b) => !b.disabled);
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };

  return (
    <div className="fixed inset-0 z-[2500] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={WELCOME.dialogLabel}
        onKeyDown={onKey}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
        className="relative flex h-full w-full flex-col bg-panel px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] text-fg sm:h-auto sm:max-w-md sm:rounded-2xl sm:border sm:border-line sm:p-8 sm:shadow-2xl"
      >
        <div className="flex justify-end">
          <button type="button" onClick={() => finishWelcome(false)} className="flex h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-muted hover:text-fg">
            {WELCOME.skip} <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col justify-center py-6 text-center">
          <div key={i} className="motion-safe:animate-fadeUp">
            <Art kind={slide.art} />
            <h2 className="mt-8 text-2xl font-bold tracking-tight text-fg" aria-live="polite">{slide.title}</h2>
            <p className="mx-auto mt-3 max-w-xs text-base leading-relaxed text-muted">{slide.text}</p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 py-4" role="group" aria-label="Screens">
          {WELCOME.slides.map((s, k) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Screen ${k + 1} of ${n}: ${s.title}`}
              aria-current={k === i ? 'step' : undefined}
              className="flex h-6 w-6 items-center justify-center"
            >
              <span className={`block h-2 rounded-full transition-all motion-reduce:transition-none ${k === i ? 'w-6 bg-accent' : 'w-2 bg-faint/60'}`} />
            </button>
          ))}
        </div>

        {last ? (
          <div className="flex flex-col gap-2">
            <button type="button" data-autofocus className="btn btn-primary h-12 text-base" onClick={() => finishWelcome(true)}>{WELCOME.start}</button>
            <button type="button" className="btn h-12 text-base" onClick={() => finishWelcome(false)}>{WELCOME.explore}</button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" className="btn h-12 flex-1 text-base" onClick={() => go(-1)} disabled={i === 0}>{WELCOME.back}</button>
            <button type="button" data-autofocus className="btn btn-primary h-12 flex-1 text-base" onClick={() => go(1)}>{WELCOME.next}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Welcome screens for first visits. Rendered by Root next to the dashboard loader,
 * so they appear before the dashboard code has even downloaded.
 */
export function WelcomeGate() {
  const ob = useOnboarding();
  return ob.welcome === 'pending' ? <Welcome /> : null;
}
