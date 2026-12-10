import { Landmark } from 'lucide-react';

const ROWS = [
  ['baseGrowth', 'GDP growth', (v) => `${v.toFixed(1)}%`],
  ['baseInflation', 'Inflation', (v) => `${v.toFixed(1)}%`],
  ['unemploymentPct', 'Unemployment', (v) => `${v.toFixed(1)}%`],
  ['gdpPerCapita', 'GDP per person', (v) => `$${Math.round(v).toLocaleString('en-US')}`],
  ['populationM', 'Population', (v) => (v >= 1000 ? `${(v / 1000).toFixed(2)} bn` : `${v.toFixed(1)} m`)],
];

/** Real World Bank / IMF figures behind a country, with source and year. */
export default function OfficialFigures({ meta }) {
  const rows = ROWS.filter(([k]) => meta.sources?.[k] && Number.isFinite(meta[k]));
  if (!rows.length) return null;
  return (
    <div>
      <div className="label flex items-center gap-1"><Landmark size={11} /> Official figures</div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-3">
        {rows.map(([k, label, fmt]) => {
          const s = meta.sources[k];
          const forecast = s.by === 'IMF' && s.year >= new Date().getFullYear();
          return (
            <li key={k}>
              <div className="text-faint">{label}</div>
              <div className="font-semibold tabular-nums">{fmt(meta[k])}</div>
              <div className="text-[10px] text-faint">{s.by} {s.year}{forecast ? ' forecast' : ''}</div>
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[10px] text-faint">
        Real figures. The live numbers above are a simulation that moves around these.
      </p>
    </div>
  );
}
