import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

/** Small "?" button that shows a short tip on hover, focus or tap. Esc closes it. */
export default function InfoTip({ text, label = 'More info' }) {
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
        className="-m-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-faint hover:text-accent focus-visible:text-accent"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(true)} // closes with Esc, a tap elsewhere, or moving focus/pointer away
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <HelpCircle size={13} aria-hidden="true" />
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-1/2 top-full z-[1400] mt-1 w-60 -translate-x-1/2 rounded-lg border border-line bg-panel p-2.5 text-xs font-normal leading-relaxed text-fg shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}
