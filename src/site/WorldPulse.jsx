import { useMemo } from 'react';
import { DOT_ROWS, DOT_STEP, DOT_LAT0 } from './landDots';
import { CITIES } from '../data/cities';

const S = 2; // svg units per degree
const W = 360 * S;
const H = 138 * S;
const px = (lng) => (lng + 180) * S;
const py = (lat) => (DOT_LAT0 - lat) * S;

// A few real trade lanes between hubs that exist in the dashboard.
const LANES = [['sha', 'lon'], ['sin', 'dxb'], ['dxb', 'lon'], ['nyc', 'lon'], ['sao', 'los'], ['bom', 'dxb'], ['tyo', 'sfo'], ['sha', 'sin']];
const HOT = { khi: 'warn', ist: 'warn', bue: 'down', sha: 'up', bom: 'up', los: 'warn', sao: 'up', lon: 'up', nyc: 'up', dxb: 'up', sin: 'up', tyo: 'up' };
const TONE = { up: '#38BDF8', warn: '#F59E0B', down: '#F87171' };

function dotsPath() {
  let d = '';
  const r = 1.5;
  DOT_ROWS.split('|').forEach((row, i) => {
    const lat = DOT_LAT0 - i * DOT_STEP;
    let lng = -180 + DOT_STEP / 2;
    row.split('.').map(Number).forEach((n, k) => {
      if (k % 2 === 1) {
        for (let j = 0; j < n; j += 1) {
          const x = px(lng + j * DOT_STEP);
          const y = py(lat);
          d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
        }
      }
      lng += n * DOT_STEP;
    });
  });
  return d;
}

/** Decorative dot-matrix world with the dashboard's 37 hubs and a few trade lanes. */
export default function WorldPulse({ className = '' }) {
  const land = useMemo(dotsPath, []);
  const byId = useMemo(() => Object.fromEntries(CITIES.map((c) => [c.id, c])), []);
  const lanes = LANES.filter(([a, b]) => byId[a] && byId[b]).map(([a, b], i) => {
    const A = byId[a];
    const B = byId[b];
    const x1 = px(A.lng); const y1 = py(A.lat); const x2 = px(B.lng); const y2 = py(B.lat);
    const lift = Math.min(70, Math.hypot(x2 - x1, y2 - y1) * 0.28);
    return <path key={i} d={`M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - lift} ${x2} ${y2}`} className="hero-lane" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.2" fill="none" style={{ animationDelay: `${-i * 0.3}s` }} />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" focusable="false">
      <path d={land} fill="#FFFFFF" fillOpacity="0.16" />
      {lanes}
      {CITIES.map((c, i) => {
        const tone = TONE[HOT[c.id]] || '#94A3B8';
        const x = px(c.lng); const y = py(c.lat);
        return (
          <g key={c.id}>
            {HOT[c.id] && <circle cx={x} cy={y} r="2" fill="none" stroke={tone} strokeWidth="1.2" className="hero-pulse" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />}
            <circle cx={x} cy={y} r={HOT[c.id] ? 3 : 2.2} fill={tone} />
          </g>
        );
      })}
    </svg>
  );
}
