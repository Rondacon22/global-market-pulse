/** Color helpers: heatmap scales + chart theme tokens (validated palette, see README). */
const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = ([r, g, b]) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
function ramp(stops, t) {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mix(stops[i], stops[i + 1], x - i);
}

export const STATUS = {
  up: '#16c060',
  down: '#ef4444',
  warn: '#f59e0b',
  watch: '#16c060',
  warning: '#f59e0b',
  critical: '#ef4444',
};

const PALETTES = {
  standard: {
    dark: { neg: ['#b83b3f', '#ef4444'], pos: ['#1f9e57', '#2fd673'], mid: '#3a4660', seq: ['#1b2c4d', '#1b64be', '#338ced', '#84b9f3'] },
    light: { neg: ['#ef8a8a', '#c92f30'], pos: ['#7fd3a0', '#0f9a47'], mid: '#e3e7ee', seq: ['#e3edf9', '#84b9f3', '#257de0', '#0f4a96'] },
  },
  // Colour-vision-deficiency friendly: blue <-> red diverging.
  cvd: {
    dark: { neg: ['#a94446', '#eb6263'], pos: ['#2370cd', '#84b9f3'], mid: '#3a4660', seq: ['#1b2c4d', '#1b64be', '#338ced', '#84b9f3'] },
    light: { neg: ['#ef9a9a', '#c92f30'], pos: ['#9dc8f7', '#1757ac'], mid: '#e3e7ee', seq: ['#e3edf9', '#84b9f3', '#257de0', '#0f4a96'] },
  },
};

/**
 * Map a value to a heat color. `goodHigh` false (e.g. inflation) flips the poles
 * so "bad" is always the red end.
 */
export function heatColor(value, scale, { goodHigh = true, theme = 'dark', palette = 'standard' } = {}) {
  if (value == null || Number.isNaN(value)) return theme === 'dark' ? '#1a2538' : '#dfe4ec';
  const p = PALETTES[palette][theme];
  if (scale.type === 'sequential') {
    return ramp(p.seq, (value - scale.min) / (scale.max - scale.min));
  }
  const above = value >= scale.mid;
  const t = above ? (value - scale.mid) / (scale.max - scale.mid) : (scale.mid - value) / (scale.mid - scale.min);
  const goodSide = goodHigh ? above : !above;
  const pole = goodSide ? p.pos : p.neg;
  return ramp([p.mid, pole[0], pole[1]], Math.min(1, t));
}

export function legendStops(scale, opts, n = 9) {
  return Array.from({ length: n }, (_, i) => heatColor(scale.min + ((scale.max - scale.min) * i) / (n - 1), scale, opts));
}

/** Chart tokens for Recharts. Categorical slots from the validated reference palette. */
export function chartTheme(theme) {
  const dark = theme === 'dark';
  return {
    dark,
    surface: dark ? '#0f1a2e' : '#ffffff',
    grid: dark ? '#1f2c45' : '#e7eaf0',
    axis: dark ? '#3b4a66' : '#c2c8d2',
    text: dark ? '#e6ecf5' : '#141b2a',
    muted: dark ? '#8a9ab5' : '#5f6b7e',
    series: dark
      ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
      : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
    up: dark ? '#22c55e' : '#0f9a47',
    down: dark ? '#f05252' : '#dc3c3d',
    warn: '#f59e0b',
    accent: dark ? '#38bdf8' : '#0284c7',
    neutral: dark ? '#55657f' : '#b8c0cc',
  };
}
