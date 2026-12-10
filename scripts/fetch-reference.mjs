/**
 * Fetches official country figures from the World Bank and IMF (both free, no key)
 * and writes src/data/reference.json. The simulation and the dashboard read that file,
 * so the server and every browser use exactly the same numbers.
 *
 * Runs in the deploy workflow (every deploy and once a week). If a source can't be
 * reached, the previous file is kept, so a deploy never fails because of it.
 *
 *   node scripts/fetch-reference.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = new URL('../src/data/reference.json', import.meta.url);
const SRC = readFileSync(new URL('../src/data/countries.js', import.meta.url), 'utf8');
const ISO3 = [...SRC.matchAll(/^\s*\['([A-Z]{3})', /gm)].map((m) => m[1]);

// World Bank indicator → field used by the app.
const WB = {
  populationM: { code: 'SP.POP.TOTL', fn: (v) => +(v / 1e6).toFixed(2) },
  gdpPerCapita: { code: 'NY.GDP.PCAP.CD', fn: (v) => Math.round(v) },
  urbanPct: { code: 'SP.URB.TOTL.IN.ZS', fn: (v) => +v.toFixed(1) },
  femalePct: { code: 'SP.POP.TOTL.FE.ZS', fn: (v) => +v.toFixed(1) },
  internetPct: { code: 'IT.NET.USER.ZS', fn: (v) => +v.toFixed(1) },
  gini: { code: 'SI.POV.GINI', fn: (v) => +v.toFixed(1) },
  unemploymentPct: { code: 'SL.UEM.TOTL.ZS', fn: (v) => +v.toFixed(1) },
  wbGrowth: { code: 'NY.GDP.MKTP.KD.ZG', fn: (v) => +v.toFixed(2) },
  wbInflation: { code: 'FP.CPI.TOTL.ZG', fn: (v) => +v.toFixed(2) },
};
// IMF World Economic Outlook series (includes this year's projection).
const IMF = { imfGrowth: 'NGDP_RPCH', imfInflation: 'PCPIPCH' };

async function getJson(url, tries = 3) {
  for (let i = 1; ; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { 'user-agent': 'global-market-pulse reference fetch' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${url.split('?')[0]}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

const values = Object.fromEntries(ISO3.map((c) => [c, {}]));
const years = Object.fromEntries(ISO3.map((c) => [c, {}]));
const errors = [];

await Promise.all(Object.entries(WB).map(async ([field, { code, fn }]) => {
  try {
    const json = await getJson(`https://api.worldbank.org/v2/country/${ISO3.join(';')}/indicator/${code}?format=json&per_page=2000&mrnev=1`);
    (json[1] || []).forEach((r) => {
      if (r.value == null || !values[r.countryiso3code] || values[r.countryiso3code][field] != null) return;
      values[r.countryiso3code][field] = fn(r.value);
      years[r.countryiso3code][field] = Number(r.date);
    });
  } catch (e) { errors.push(`World Bank ${code}: ${e.message}`); }
}));

const thisYear = new Date().getUTCFullYear();
await Promise.all(Object.entries(IMF).map(async ([field, series]) => {
  try {
    const json = await getJson(`https://www.imf.org/external/datamapper/api/v1/${series}`);
    const byCountry = json?.values?.[series] || {};
    ISO3.forEach((iso) => {
      const s = byCountry[iso];
      if (!s) return;
      const y = [thisYear, thisYear - 1].find((yy) => s[yy] != null);
      if (y == null) return;
      values[iso][field] = +Number(s[y]).toFixed(2);
      years[iso][field] = y;
    });
  } catch (e) { errors.push(`IMF ${series}: ${e.message}`); }
}));

// Keep last run's value for anything a source didn't return this time.
let prev = {};
try { prev = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* first run */ }
ISO3.forEach((iso) => {
  Object.entries(prev.values?.[iso] || {}).forEach(([field, v]) => {
    if (values[iso][field] == null && (field in WB || field in IMF)) {
      values[iso][field] = v;
      years[iso][field] = prev.years?.[iso]?.[field];
    }
  });
});

const filled = ISO3.filter((c) => Object.keys(values[c]).length >= 5).length;
if (filled < ISO3.length * 0.8) {
  console.warn(`Only ${filled}/${ISO3.length} countries fetched; keeping the existing reference file.`, errors);
  process.exit(0);
}
const out = {
  fetchedAt: new Date().toISOString().slice(0, 10),
  sources: {
    worldBank: 'World Bank World Development Indicators (latest available year)',
    imf: `IMF World Economic Outlook, ${thisYear} estimate or projection`,
  },
  values,
  years,
};
writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
console.log(`Reference data: ${filled}/${ISO3.length} countries, ${errors.length} source errors.${errors.length ? `\n${errors.join('\n')}` : ''}`);
