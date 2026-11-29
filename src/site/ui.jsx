import { useEffect, useRef, useState } from 'react';
import { Activity, ChevronRight } from 'lucide-react';
import { Link } from './router';
import { DATA_CONFIG } from '../services/config';

/** The brand mark (kept from the dashboard): pulse line in a rounded square. */
export function Logo({ dark = false, compact = false }) {
  return (
    <span className="flex items-center gap-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-white/10 ring-1 ring-sky/40' : 'bg-navy'}`}>
        <Activity size={20} strokeWidth={2.4} className="text-sky" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className={`block text-[15px] font-bold tracking-tight ${dark ? 'text-white' : 'text-ink'}`}>Global Market Pulse</span>
          <span className={`block text-[11px] font-semibold uppercase tracking-[0.16em] ${dark ? 'text-[#94A3B8]' : 'text-slate'}`}>Market intelligence</span>
        </span>
      )}
    </span>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-slate">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} aria-hidden="true" className="text-[#94A3B8]" />}
            {it.to ? <Link to={it.to} className="rounded hover:text-ink hover:underline">{it.label}</Link> : <span aria-current="page" className="font-medium text-ink">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Inner-page header: breadcrumb, eyebrow, H1 and intro. */
export function PageHero({ crumb, eyebrow, title, intro, children }) {
  return (
    <section className="border-b border-stone bg-mist">
      <div className="s-container pb-16 pt-8 sm:pb-20 sm:pt-10">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: crumb }]} />
        <div className="mt-10 grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-9">
            {eyebrow && <p className="s-eyebrow">{eyebrow}</p>}
            <h1 className="s-h1 mt-4 text-ink">{title}</h1>
            {intro && <p className="s-lead mt-6 max-w-3xl">{intro}</p>}
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Fade-and-rise when scrolled into view (skipped for reduced motion; see main.jsx). */
export function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !document.documentElement.classList.contains('motion') || !('IntersectionObserver' in window)) { el?.classList.add('in'); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined} {...rest}>{children}</Tag>;
}

/** Counts up once when visible; shows the final number straight away for reduced motion. */
export function CountUp({ value, suffix = '' }) {
  const ref = useRef(null);
  const [n, setN] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || !document.documentElement.classList.contains('motion') || !('IntersectionObserver' in window)) return undefined;
    setN(0);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 1100);
        setN(Math.round(value * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <span ref={ref} className="num">{n}{suffix}</span>;
}

/** POST JSON to the alert server. Resolves to { ok, data, error, fields }. */
export async function postServer(path, body) {
  if (!DATA_CONFIG.alertServer) return { ok: false, error: 'The message service is not connected on this copy of the site.' };
  try {
    const res = await fetch(`${DATA_CONFIG.alertServer}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || `Something went wrong (error ${res.status}). Please try again.`, fields: data.fields || {}, data };
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'We could not reach the server. Check your connection and try again.' };
  }
}

export function SectionHeading({ eyebrow, title, intro, center = false, id }) {
  return (
    <div className={center ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      {eyebrow && <p className="s-eyebrow">{eyebrow}</p>}
      <h2 id={id} className="s-h2 mt-4">{title}</h2>
      {intro && <p className="s-lead mt-6">{intro}</p>}
    </div>
  );
}
