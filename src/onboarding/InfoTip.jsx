import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

/** Small "?" button that shows a short tip on hover, focus or tap. Esc closes it. */
const TONES = {
  app: { btn: 'text-faint hover:text-accent focus-visible:text-accent', tip: 'left-1/2 w-60 -translate-x-1/2 border-line bg-panel text-fg' },
  // Opens to the left, so it stays on screen next to labels near the right edge.
  site: { btn: 'text-slate hover:text-link focus-visible:text-link', tip: 'right-[-8px] w-[min(17rem,80vw)] border-navy bg-navy text-sm text-white' },
};

export default function InfoTip({ text, label = 'More info', tone = 'app', size = 13 }) {
  const t = TONES[tone];
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex normal-case tracking-normal" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className={`-m-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full ${t.btn}`}
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(true)} // closes with Esc, a tap elsewhere, or moving focus/pointer away
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <HelpCircle size={size} aria-hidden="true" />
      </button>
      {open && (
        <span id={id} role="tooltip" className={`absolute top-full z-[1400] mt-1 rounded-lg border p-2.5 text-xs font-normal leading-relaxed shadow-xl ${t.tip}`}>
          {text}
        </span>
      )}
    </span>
  );
}
