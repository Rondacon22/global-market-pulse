/**
 * IMF DataMapper API adapter (public, no key).
 * Docs: https://www.imf.org/external/datamapper/api/help
 * PCPIPCH = inflation (avg consumer prices, % change); NGDP_RPCH = real GDP growth.
 */
import { getJson } from './http';

export const IMF_SERIES = { inflation: 'PCPIPCH', growth: 'NGDP_RPCH' };

export async function fetchImfSeries(series, iso3List, year = new Date().getFullYear()) {
  const json = await getJson(`https://www.imf.org/external/datamapper/api/v1/${series}/${iso3List.join('/')}`);
  const values = json?.values?.[series] || {};
  return Object.fromEntries(
    Object.entries(values).map(([iso, byYear]) => [iso, byYear[year] ?? byYear[year - 1] ?? null]),
  );
}
