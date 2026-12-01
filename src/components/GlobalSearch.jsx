import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, MapPin, Globe2, Layers } from 'lucide-react';
import { COUNTRIES, COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { CITIES } from '../data/cities';
import { SECTORS } from '../data/sectors';
import { useMarket } from '../store/MarketContext';

function buildIndex() {
  return [
    ...COUNTRIES.map((c) => ({ kind: 'country', id: c.iso3, label: c.name, sub: c.region, icon: flagEmoji(c.iso2), terms: `${c.name} ${c.iso3} ${c.iso2} ${c.region} ${c.currency} ${c.stockIndex}`.toLowerCase() })),
    ...CITIES.map((c) => ({ kind: 'city', id: c.id, label: c.name, sub: `${COUNTRY_BY_ISO3[c.iso3].name} · ${c.specialty} hub`, terms: `${c.name} ${COUNTRY_BY_ISO3[c.iso3].name} ${c.specialty}`.toLowerCase() })),
    ...SECTORS.map((s) => ({ kind: 'sector', id: s.id, label: s.name, sub: 'Sector — show demand heatmap', terms: `${s.name} ${s.short} sector`.toLowerCase() })),
  ];
}

export default function GlobalSearch() {
  const { select, setSector, setMetric, setTab } = useMarket();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const index = useMemo(buildIndex, []);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return index
      .map((r) => ({ r, score: r.label.toLowerCase().startsWith(s) ? 0 : r.terms.includes(s) ? 1 : 9 }))
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score)
      .slice(0, 9)
      .map((x) => x.r);
  }, [q, index]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && document.activeElement?.tagName !== 'INPUT')) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    const onClick = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, []);

  const choose = (r) => {
    if (r.kind === 'sector') {
      setSector(r.id);
      setMetric('demand');
      setTab('overview');
    } else {
      setTab('overview');
      select({ type: r.kind, id: r.id });
    }
    setQ('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const Icon = { country: Globe2, city: MapPin, sector: Layers };

  return (
    <div ref={boxRef} data-tour="search" className="relative w-full max-w-md">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
      <input
        ref={inputRef}
        className="input h-9 pl-9 pr-12"
        placeholder="Search countries, cities, sectors…"
        value={q}
        aria-label="Global search"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          if (e.key === 'Enter' && results[active]) choose(results[active]);
          if (e.key === 'Escape') { setOpen(false); e.currentTarget.blur(); }
        }}
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 text-[10px] text-faint sm:block">/</kbd>
      {open && results.length > 0 && (
        <ul className="absolute z-[1300] mt-1 w-full overflow-hidden rounded-xl border border-line bg-panel py-1 shadow-2xl animate-fadeUp">
          {results.map((r, i) => {
            const I = Icon[r.kind];
            return (
              <li key={`${r.kind}-${r.id}`}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(r)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === active ? 'bg-raised' : ''}`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-raised text-base">
                    {r.kind === 'country' ? r.icon : <I size={14} className="text-accent" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-fg">{r.label}</span>
                    <span className="block truncate text-xs text-muted">{r.sub}</span>
                  </span>
                  <span className="ml-auto text-[10px] uppercase tracking-wider text-faint">{r.kind}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
