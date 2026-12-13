import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { fmtChange } from '../engine/alertEngine';
import { SeverityBadge } from './ui';
import { alertFlag, CategoryBadge } from './AlertPanel';

const SHOW_MS = 6000;

/** Closes the pop-up after a few seconds, but waits while the pointer or focus is on it. */
function useAutoDismiss(id, paused, onDismiss) {
  useEffect(() => {
    if (paused) return undefined;
    const t = setTimeout(() => onDismiss(id), SHOW_MS);
    return () => clearTimeout(t);
  }, [id, paused]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Toast({ t }) {
  const { dismissToast, openAlert, setTab } = useMarket();
  const [paused, setPaused] = useState(false);
  useAutoDismiss(t.toastId, paused, dismissToast);
  const ring = { critical: 'ring-down/50', warning: 'ring-warn/50', watch: 'ring-up/40' }[t.severity];
  const bar = t.severity === 'critical' ? 'bg-down' : t.severity === 'warning' ? 'bg-warn' : 'bg-up';
  const settings = () => {
    dismissToast(t.toastId);
    setTab('alerts');
    setTimeout(() => document.getElementById('popup-settings')?.scrollIntoView({ block: 'center' }), 400);
  };
  return (
    <div
      className={`pointer-events-auto overflow-hidden rounded-xl border border-line bg-panel/95 shadow-2xl ring-1 backdrop-blur animate-slideIn ${ring}`}
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex items-start gap-3 p-3">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => { if (t.summary) setTab('alerts'); else openAlert(t); dismissToast(t.toastId); }}
        >
          {t.summary ? (
            <>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={t.severity} />
                <span className="text-sm font-semibold text-fg">{t.summary} new alerts</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-muted">
                {t.places.slice(0, 3).join(', ')}{t.places.length > 3 ? ` and ${t.places.length - 3} more` : ''}. Tap to see them all.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={t.severity} />
                <span className="truncate text-sm font-semibold text-fg">{alertFlag(t)} {t.location}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg">
                <CategoryBadge a={t} />
                {t.category !== 'route' && <span>{t.metric} <b className="num">{fmtChange(t.change, t.unit)}</b>{t.window !== 'now' && <span className="text-faint"> in {t.window}</span>}</span>}
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted">{t.message}</p>
            </>
          )}
        </button>
        <button type="button" className="-m-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-faint hover:text-fg" onClick={() => dismissToast(t.toastId)} aria-label="Dismiss"><X size={14} /></button>
      </div>
      <div className="flex justify-end border-t border-line/60 px-3 py-1.5">
        <button type="button" className="text-[11px] font-semibold text-accent hover:underline" onClick={settings}>Fewer pop-ups</button>
      </div>
      <div className={`h-0.5 origin-left ${bar}`} style={{ animation: `toastTimer ${SHOW_MS}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }} />
    </div>
  );
}

/** At most one pop-up on screen (see pushToasts in MarketContext). */
export default function Toasts() {
  const { toasts } = useMarket();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[1500] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {toasts.slice(0, 1).map((t) => <Toast key={t.toastId} t={t} />)}
    </div>
  );
}
