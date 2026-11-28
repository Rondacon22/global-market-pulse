/**
 * World Bank Indicators API adapter (public, no key).
 * Docs: https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
 * Maps indicator codes onto the country fields used across the app.
 */
import { getJson } from './http';

export const WORLD_BANK_INDICATORS = {
  populationM: { code: 'SP.POP.TOTL', transform: (v) => v / 1e6 },
  gdpPerCapita: { code: 'NY.GDP.PCAP.CD' },
  urbanPct: { code: 'SP.URB.TOTL.IN.ZS' },
  femalePct: { code: 'SP.POP.TOTL.FE.ZS' },
  internetPct: { code: 'IT.NET.USER.ZS' },
  tertiaryPct: { code: 'SE.TER.ENRR' },
  gini: { code: 'SI.POV.GINI' },
  baseInflation: { code: 'FP.CPI.TOTL.ZG' },
  baseGrowth: { code: 'NY.GDP.MKTP.KD.ZG' },
};

/** Latest non-null value of one indicator for many countries: { ISO3: value }. */
export async function fetchIndicator(code, iso3List) {
  const url = `https://api.worldbank.org/v2/country/${iso3List.join(';')}/indicator/${code}?format=json&per_page=2000&mrnev=1`;
  const json = await getJson(url);
  const rows = Array.isArray(json) ? json[1] || [] : [];
  const out = {};
  rows.forEach((r) => {
    if (r.value != null && out[r.countryiso3code] == null) out[r.countryiso3code] = r.value;
  });
  return out;
}

/** Fetch all mapped indicators → { ISO3: { field: value } }. Failures are skipped. */
export async function fetchDemographics(iso3List) {
  const result = {};
  await Promise.all(
    Object.entries(WORLD_BANK_INDICATORS).map(async ([field, { code, transform }]) => {
      try {
        const values = await fetchIndicator(code, iso3List);
        Object.entries(values).forEach(([iso, v]) => {
          result[iso] = result[iso] || {};
          result[iso][field] = transform ? transform(v) : v;
        });
      } catch (e) {
        console.warn(`[WorldBank] ${code} failed`, e.message);
      }
    }),
  );
  return result;
}
