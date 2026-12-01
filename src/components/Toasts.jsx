import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { fmtChange } from '../engine/alertEngine';
import { SeverityBadge } from './ui';
import { alertFlag, CategoryBadge } from './AlertPanel';
import { whatsappEnabled } from '../whatsapp/whatsapp';

function AutoDismiss({ id, onDismiss }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(id), 7000);
    return () => clearTimeout(t);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function Toasts() {
  const { toasts, dismissToast, openAlert } = useMarket();
  return (
    <div className={`pointer-events-none fixed ${whatsappEnabled() ? 'bottom-24' : 'bottom-4'} right-4 z-[1500] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2`} aria-live="polite">
      {toasts.map((t) => {
        const ring = { critical: 'ring-down/50', warning: 'ring-warn/50', watch: 'ring-up/40' }[t.severity];
        return (
          <div key={t.toastId} className={`pointer-events-auto overflow-hidden rounded-xl border border-line bg-panel/95 shadow-2xl ring-1 backdrop-blur animate-slideIn ${ring}`} role="status">
            <AutoDismiss id={t.toastId} onDismiss={dismissToast} />
            <div className="flex items-start gap-3 p-3">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => { openAlert(t); dismissToast(t.toastId); }}
              >
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={t.severity} />
                  <span className="truncate text-sm font-semibold text-fg">{alertFlag(t)} {t.location}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-fg">
                  <CategoryBadge a={t} />
                  {t.category !== 'route' && <span>{t.metric} <b className="num">{fmtChange(t.change, t.unit)}</b>{t.window !== 'now' && <span className="text-faint"> in {t.window}</span>}</span>}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted">{t.message}</p>
              </button>
              <button type="button" className="text-faint hover:text-fg" onClick={() => dismissToast(t.toastId)} aria-label="Dismiss"><X size={14} /></button>
            </div>
            <div className={`h-0.5 origin-left ${t.severity === 'critical' ? 'bg-down' : t.severity === 'warning' ? 'bg-warn' : 'bg-up'}`} style={{ animation: 'toastTimer 7s linear forwards' }} />
          </div>
        );
      })}
    </div>
  );
}
