import { useState } from 'react';
import { ChevronDown, ListOrdered } from 'lucide-react';

const startOpen = () => {
  try { return window.matchMedia('(min-width: 640px)').matches; } catch { return true; }
};

/**
 * Map legend that folds down to a small button. Closed by default on phones so it
 * doesn't cover the map; open by default on wider screens.
 */
export default function MapLegend({ title, children, className = '' }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`absolute bottom-3 left-3 z-[500] max-w-[calc(100%-24px)] ${className}`}>
      {open ? (
        <div className="w-[min(290px,calc(100vw-48px))] rounded-lg border border-line bg-panel/95 px-3 py-2 shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-expanded="true"
            className="-mx-1 mb-1 flex w-[calc(100%+8px)] items-center justify-between gap-2 rounded px-1 text-left text-[11px] font-semibold text-fg hover:bg-raised"
          >
            <span className="truncate">{title}</span>
            <span className="flex shrink-0 items-center gap-0.5 font-normal text-faint">Hide <ChevronDown size={12} aria-hidden="true" /></span>
          </button>
          {children}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded="false"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel/95 px-2.5 text-xs font-semibold text-fg shadow-lg backdrop-blur hover:bg-raised"
        >
          <ListOrdered size={13} className="text-accent" aria-hidden="true" /> Legend
        </button>
      )}
    </div>
  );
}

/** Small label pinned to the map so it's always clear which map this is. */
export function MapBadge({ icon: Icon, children }) {
  return (
    <div className="pointer-events-none absolute right-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/95 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-fg shadow-md backdrop-blur">
      <Icon size={12} className="text-accent" aria-hidden="true" />{children}
    </div>
  );
}
