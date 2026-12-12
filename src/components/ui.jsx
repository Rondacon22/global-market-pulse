import InfoTip from '../onboarding/InfoTip';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { Download, FileImage, FileSpreadsheet, ArrowUpRight, ArrowDownRight, ArrowRight } from 'lucide-react';
import { exportCsv, exportPng } from '../utils/export';
import { SEVERITY } from '../engine/alertEngine';

export function ExportMenu({ targetRef, rows, filename }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const rowsFn = typeof rows === 'function' ? rows : () => rows;
  return (
    <div className="relative" ref={ref} data-no-export="true">
      <button type="button" className="icon-btn h-7 w-7" title="Export" aria-label="Export" onClick={() => setOpen((o) => !o)}>
        <Download size={14} />
      </button>
      {open && (
        <div className="absolute right-0 z-[1200] mt-1 w-40 overflow-hidden rounded-lg border border-line bg-panel shadow-xl animate-fadeUp">
          <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-raised" onClick={() => { setOpen(false); exportPng(targetRef.current, filename); }}>
            <FileImage size={14} className="text-accent" /> Export PNG
          </button>
          {rows && (
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-raised" onClick={() => { setOpen(false); exportCsv(rowsFn(), filename); }}>
              <FileSpreadsheet size={14} className="text-up" /> Export CSV
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const Card = forwardRef(function Card({ title, subtitle, icon: Icon, actions, exportRows, exportName, className = '', bodyClass = 'p-4', children, info }, fwd) {
  const inner = useRef(null);
  const ref = fwd || inner;
  return (
    <section ref={ref} className={`card flex flex-col ${className}`}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-2 border-b border-line/70 px-4 py-3">
          <div className="min-w-0">
            <h2 className="card-title flex items-center gap-2">
              {Icon && <Icon size={15} className="shrink-0 text-accent" />}
              <span className="truncate">{title}</span>
              {info && <InfoTip text={info} label={`About ${typeof title === 'string' ? title : 'this'}`} />}
            </h2>
            {subtitle && <p className="card-sub mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {actions}
            {exportName && <ExportMenu targetRef={ref} rows={exportRows} filename={exportName} />}
          </div>
        </header>
      )}
      <div className={`min-h-0 flex-1 ${bodyClass}`}>{children}</div>
    </section>
  );
});

/** Trend delta: arrow + value. `good` decides colour (defaults to v>0 good). */
export function Delta({ value, unit = '%', digits = 1, invert = false, className = '', showArrow = true, flat = 0.05 }) {
  if (value == null || Number.isNaN(value)) return <span className="text-faint">—</span>;
  const isFlat = Math.abs(value) < flat;
  const positive = value > 0;
  const good = invert ? !positive : positive;
  const color = isFlat ? 'text-muted' : good ? 'text-up' : 'text-down';
  const Arrow = isFlat ? ArrowRight : positive ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`num inline-flex items-center gap-0.5 font-semibold ${color} ${className}`}>
      {showArrow && <Arrow size={13} strokeWidth={2.5} aria-hidden />}
      {positive ? '+' : ''}{value.toFixed(digits)}{unit}
    </span>
  );
}

export function SeverityBadge({ severity, compact = false }) {
  const s = SEVERITY[severity];
  return (
    <span className={`badge badge-${severity}`}>
      <span aria-hidden>{s.emoji}</span>
      {!compact && s.label}
    </span>
  );
}

/** Small trend line with a soft fill. Plain SVG, so the first screen doesn't need the chart library. */
export function Sparkline({ data, color, height = 36, dataKey = 'v' }) {
  const id = useRef(`sg${Math.random().toString(36).slice(2, 8)}`).current;
  const vals = (data || []).map((d) => d[dataKey]).filter(Number.isFinite);
  if (vals.length < 2) return <div style={{ height }} />;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const W = 100;
  const H = height;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, 2 + (1 - (v - min) / span) * (H - 4)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('');
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} stroke="none" />
      <path d={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Recharts tooltip styled to match the app. */
export function ChartTooltip({ active, payload, label, formatter, labelFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-panel/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      {label != null && <div className="mb-1 font-semibold text-fg">{labelFormatter ? labelFormatter(label, payload) : label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey + p.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill }} />
            {p.name}
          </span>
          <span className="num font-semibold text-fg">{formatter ? formatter(p.value, p) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange, size = 'sm', className = '' }) {
  return (
    <div className={`inline-flex rounded-lg border border-line bg-raised p-0.5 ${className}`} role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-md px-2.5 ${size === 'sm' ? 'py-1 text-xs' : 'py-1.5 text-sm'} font-semibold transition-colors ${value === o.id ? 'bg-accent/20 text-fg shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.5)]' : 'text-muted hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Picks which part of a busy tab is shown, so only one big section is on
 * screen at a time. Scrolls sideways on small phones instead of wrapping.
 */
export function SectionSwitch({ label, options, value, onChange }) {
  return (
    <nav aria-label={label} className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <Segmented size="md" options={options} value={value} onChange={onChange} className="whitespace-nowrap" />
    </nav>
  );
}

export function Stat({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2">
      <div className="text-[11px] font-medium uppercase tracking-wider text-faint">{label}</div>
      <div className="num mt-0.5 text-base font-semibold text-fg">{value}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="flex h-full min-h-[80px] items-center justify-center p-4 text-center text-sm text-muted">{children}</div>;
}
