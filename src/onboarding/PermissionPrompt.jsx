import { useEffect, useRef } from 'react';
import { BellRing, Check } from 'lucide-react';
import { PERMISSION } from './content';

/**
 * Explains why before the browser's own "Allow notifications?" prompt.
 * `onAllow` should trigger the real system prompt; `onLater` just closes this.
 */
export default function PermissionPrompt({ onAllow, onLater }) {
  const box = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector('[data-autofocus]')?.focus();
    return () => prev?.focus?.();
  }, []);
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onLater(); }
    if (e.key === 'Tab') {
      const f = box.current.querySelectorAll('button');
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  return (
    <div className="fixed inset-0 z-[2500] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onLater(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="perm-title" aria-describedby="perm-text" onKeyDown={onKey} className="w-full rounded-t-2xl border border-line bg-panel p-6 pb-[max(24px,env(safe-area-inset-bottom))] text-fg shadow-2xl sm:max-w-sm sm:rounded-2xl">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent"><BellRing size={28} aria-hidden="true" /></span>
        <h2 id="perm-title" className="mt-4 text-xl font-bold">{PERMISSION.title}</h2>
        <p id="perm-text" className="mt-2 text-sm leading-relaxed text-muted">{PERMISSION.text}</p>
        <ul className="mt-4 space-y-2">
          {PERMISSION.points.map((p) => <li key={p} className="flex gap-2 text-sm text-fg"><Check size={16} className="mt-0.5 shrink-0 text-up" aria-hidden="true" />{p}</li>)}
        </ul>
        <p className="mt-4 text-xs text-muted">{PERMISSION.next}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button type="button" data-autofocus className="btn btn-primary h-12 text-base" onClick={onAllow}>{PERMISSION.allow}</button>
          <button type="button" className="btn h-12 text-base" onClick={onLater}>{PERMISSION.later}</button>
        </div>
      </div>
    </div>
  );
}
