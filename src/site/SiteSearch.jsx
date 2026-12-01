import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, CornerDownLeft, FileText, LayoutDashboard, Globe2, HelpCircle } from 'lucide-react';
import { navigate } from './router';
import { PAGES, APP_TABS } from './meta';
import { FEATURES, FAQ, USE_CASES } from './content';
import { GUIDES } from './pages/Help';
import { COUNTRIES } from '../data/countries';

const GROUPS = { page: { label: 'Pages', icon: FileText }, app: { label: 'Dashboard', icon: LayoutDashboard }, country: { label: 'Countries', icon: Globe2 }, help: { label: 'Help', icon: HelpCircle } };

function buildIndex() {
  const items = [];
  Object.entries(PAGES).filter(([, m]) => !m.noindex).forEach(([to, m]) => items.push({ group: 'page', to, label: m.label, hint: m.description }));
  FEATURES.forEach((f) => items.push({ group: 'page', to: `/features#${f.id}`, label: f.title, hint: f.summary }));
  USE_CASES.forEach((u) => items.push({ group: 'page', to: `/use-cases#${u.id}`, label: `Use case: ${u.who}`, hint: u.goal }));
  GUIDES.forEach((g) => items.push({ group: 'help', to: `/help#${g.id}`, label: `How to: ${g.title.toLowerCase()}`, hint: g.why }));
  items.push({ group: 'page', to: '/about#methodology', label: 'Methodology', hint: 'How the simulation and data sources work' });
  APP_TABS.forEach((t) => items.push({ group: 'app', to: t.path, label: t.label, hint: t.description }));
  COUNTRIES.forEach((c) => items.push({ group: 'country', to: `/app#country-${c.iso3}`, label: c.name, hint: `${c.region} · ${c.stockIndex} · open on the live map`, extra: c.iso3 }));
  FAQ.forEach((f, i) => items.push({ group: 'help', to: `/about#faq-${i}`, label: f.q, hint: f.a }));
  return items;
}

function score(item, q) {
  const l = item.label.toLowerCase();
  if (l === q || item.extra?.toLowerCase() === q) return 100;
  if (l.startsWith(q)) return 80;
  if (l.includes(q)) return 60;
  if (item.hint.toLowerCase().includes(q)) return 30;
  return 0;
}

/** Site-wide search dialog: pages, features, dashboard sections, countries and FAQ. */
export default function SiteSearch({ open, onClose }) {
  const index = useMemo(buildIndex, []);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const dialog = useRef(null);
  const returnTo = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    returnTo.current = document.activeElement;
    setQ('');
    setActive(0);
    requestAnimationFrame(() => input.current?.focus());
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; returnTo.current?.focus?.(); };
  }, [open]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [...index.filter((i) => i.group === 'app'), ...index.filter((i) => i.group === 'page').slice(0, 5)];
    return index.map((i) => [score(i, s), i]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, i]) => i);
  }, [q, index]);

  if (!open) return null;
  const go = (item) => { onClose(); navigate(item.to); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active]); }
    else if (e.key === 'Tab') {
      // Keep focus inside the dialog.
      const f = dialog.current.querySelectorAll('input, button');
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };

  let lastGroup = null;
  return (
    <div className="fixed inset-0 z-[2000] flex items-start justify-center bg-ink/50 px-4 pt-[10vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Search the site" className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-stone" onKeyDown={onKey}>
        <div className="flex items-center gap-3 border-b border-stone px-4">
          <Search size={20} className="shrink-0 text-slate" aria-hidden="true" />
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            className="h-16 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-[#64748B] focus:outline-none"
            placeholder="Search pages, features, countries…"
            role="combobox"
            aria-expanded="true"
            aria-controls="site-search-results"
            aria-activedescendant={results[active] ? `ssr-${active}` : undefined}
            aria-label="Search"
          />
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate hover:bg-mist hover:text-ink" aria-label="Close search"><X size={20} /></button>
        </div>
        <ul id="site-search-results" role="listbox" aria-label="Results" className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-4 py-8 text-center text-slate">No results for “{q}”. Try a country, a feature or a question.</li>}
          {results.map((item, i) => {
            const header = item.group !== lastGroup;
            lastGroup = item.group;
            const G = GROUPS[item.group];
            return (
              <li key={`${item.to}-${item.label}`} role="none">
                {header && <div className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-slate" aria-hidden="true">{G.label}</div>}
                <div
                  id={`ssr-${i}`}
                  role="option"
                  aria-selected={i === active}
                  tabIndex={-1}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === active ? 'bg-mist' : ''}`}
                >
                  <G.icon size={18} className="shrink-0 text-link" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{item.label}</span>
                    <span className="block truncate text-sm text-slate">{item.hint}</span>
                  </span>
                  {i === active && <CornerDownLeft size={16} className="shrink-0 text-slate" aria-hidden="true" />}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="hidden items-center gap-4 border-t border-stone px-4 py-3 text-xs text-slate sm:flex">
          <span><kbd className="rounded border border-stone px-1.5 py-0.5 font-sans">↑</kbd> <kbd className="rounded border border-stone px-1.5 py-0.5 font-sans">↓</kbd> to move</span>
          <span><kbd className="rounded border border-stone px-1.5 py-0.5 font-sans">Enter</kbd> to open</span>
          <span><kbd className="rounded border border-stone px-1.5 py-0.5 font-sans">Esc</kbd> to close</span>
        </div>
      </div>
    </div>
  );
}
