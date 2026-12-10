import REFERENCE from './reference.json';

/**
 * Country reference data.
 *
 * ROWS holds fallback values. Real figures from the World Bank and the IMF
 * (src/data/reference.json, refreshed by scripts/fetch-reference.mjs on
 * every deploy and weekly) replace them where available. The same file is
 * bundled into the browser and the alert server, so both run the market
 * simulation from identical numbers.
 *
 * Columns:
 * iso3, isoNumeric (world-atlas id), iso2, name, region, lat, lng,
 * populationM, gdpPerCapitaUSD, medianAge, urbanPct, femalePct,
 * internetPct, smartphonePct, tertiaryPct, gini,
 * baseGrowthPct, baseInflationPct, currency, stockIndex
 */
const ROWS = [
  ['USA', '840', 'US', 'United States', 'North America', 39.8, -98.6, 335, 81600, 38.5, 83, 50.5, 92, 82, 50, 41.3, 2.5, 3.0, 'USD', 'S&P 500'],
  ['CAN', '124', 'CA', 'Canada', 'North America', 56.1, -106.3, 40, 53400, 41.6, 82, 50.3, 94, 85, 60, 31.7, 1.2, 2.4, 'CAD', 'S&P/TSX'],
  ['MEX', '484', 'MX', 'Mexico', 'Latin America', 23.6, -102.5, 129, 13800, 29.3, 81, 51.2, 81, 72, 28, 43.5, 1.5, 4.7, 'MXN', 'S&P/BMV IPC'],
  ['BRA', '076', 'BR', 'Brazil', 'Latin America', -14.2, -51.9, 216, 10400, 33.5, 88, 51.0, 84, 70, 23, 52.0, 2.9, 4.4, 'BRL', 'Ibovespa'],
  ['ARG', '032', 'AR', 'Argentina', 'Latin America', -38.4, -63.6, 46, 13700, 32.4, 92, 51.0, 89, 72, 37, 40.7, -1.0, 32, 'ARS', 'S&P MERVAL'],
  ['CHL', '152', 'CL', 'Chile', 'Latin America', -35.7, -71.5, 19.6, 17000, 36.0, 88, 50.6, 90, 78, 33, 43.0, 2.3, 4.2, 'CLP', 'S&P IPSA'],
  ['COL', '170', 'CO', 'Colombia', 'Latin America', 4.6, -74.3, 52, 7000, 31.5, 82, 51.2, 75, 65, 30, 54.8, 1.6, 6.0, 'COP', 'MSCI COLCAP'],
  ['PER', '604', 'PE', 'Peru', 'Latin America', -9.2, -75.0, 34, 7800, 30.0, 79, 50.5, 75, 62, 30, 40.2, 2.8, 2.5, 'PEN', 'S&P/BVL'],
  ['GBR', '826', 'GB', 'United Kingdom', 'Europe', 54.0, -2.5, 68, 49000, 40.5, 84, 50.6, 96, 88, 50, 32.4, 1.0, 3.1, 'GBP', 'FTSE 100'],
  ['DEU', '276', 'DE', 'Germany', 'Europe', 51.2, 10.4, 84, 52700, 45.7, 78, 50.6, 93, 84, 33, 31.7, 0.3, 2.3, 'EUR', 'DAX 40'],
  ['FRA', '250', 'FR', 'France', 'Europe', 46.6, 2.2, 68, 46000, 42.3, 82, 51.6, 86, 82, 42, 31.5, 0.9, 1.8, 'EUR', 'CAC 40'],
  ['ITA', '380', 'IT', 'Italy', 'Europe', 42.8, 12.6, 59, 38400, 48.0, 72, 51.3, 86, 80, 21, 34.8, 0.7, 1.4, 'EUR', 'FTSE MIB'],
  ['ESP', '724', 'ES', 'Spain', 'Europe', 40.2, -3.7, 48, 33500, 45.0, 81, 51.0, 95, 88, 41, 33.9, 2.6, 2.8, 'EUR', 'IBEX 35'],
  ['NLD', '528', 'NL', 'Netherlands', 'Europe', 52.2, 5.3, 18, 62500, 42.2, 93, 50.3, 97, 90, 45, 25.7, 1.0, 3.2, 'EUR', 'AEX'],
  ['CHE', '756', 'CH', 'Switzerland', 'Europe', 46.8, 8.2, 8.8, 99900, 42.7, 74, 50.3, 96, 88, 45, 33.1, 1.3, 1.0, 'CHF', 'SMI'],
  ['SWE', '752', 'SE', 'Sweden', 'Europe', 62.0, 15.0, 10.5, 55500, 41.0, 89, 49.8, 96, 89, 46, 29.8, 1.1, 2.0, 'SEK', 'OMX Stockholm 30'],
  ['POL', '616', 'PL', 'Poland', 'Europe', 52.1, 19.4, 37, 22100, 41.9, 60, 51.6, 87, 78, 32, 28.5, 2.9, 4.5, 'PLN', 'WIG20'],
  ['TUR', '792', 'TR', 'Türkiye', 'Europe', 39.0, 35.2, 85, 13100, 33.5, 77, 50.1, 86, 75, 25, 44.4, 3.2, 38, 'TRY', 'BIST 100'],
  ['RUS', '643', 'RU', 'Russia', 'Europe', 61.5, 96.0, 144, 13000, 40.3, 75, 53.5, 90, 77, 33, 36.0, 1.5, 8.5, 'RUB', 'MOEX'],
  ['SAU', '682', 'SA', 'Saudi Arabia', 'Middle East', 23.9, 45.1, 33, 30400, 31.8, 85, 42.0, 99, 95, 30, 45.0, 2.0, 1.9, 'SAR', 'Tadawul TASI'],
  ['ARE', '784', 'AE', 'United Arab Emirates', 'Middle East', 23.4, 53.8, 9.8, 52000, 38.4, 87, 30.6, 100, 97, 25, 26.0, 4.0, 2.2, 'AED', 'FTSE ADX'],
  ['ISR', '376', 'IL', 'Israel', 'Middle East', 31.0, 34.9, 9.8, 52200, 30.4, 93, 50.2, 92, 85, 50, 37.9, 1.5, 3.0, 'ILS', 'TA-35'],
  ['QAT', '634', 'QA', 'Qatar', 'Middle East', 25.3, 51.2, 2.7, 81400, 33.7, 99, 28.0, 99, 96, 30, 41.0, 2.0, 1.5, 'QAR', 'QE Index'],
  ['EGY', '818', 'EG', 'Egypt', 'Africa', 26.8, 30.8, 113, 3500, 24.1, 43, 49.5, 72, 60, 22, 31.5, 3.8, 22, 'EGP', 'EGX 30'],
  ['NGA', '566', 'NG', 'Nigeria', 'Africa', 9.1, 8.7, 224, 1600, 18.1, 54, 49.5, 55, 45, 10, 35.1, 3.0, 28, 'NGN', 'NGX ASI'],
  ['ZAF', '710', 'ZA', 'South Africa', 'Africa', -30.6, 22.9, 61, 6000, 28.0, 69, 51.3, 75, 65, 12, 63.0, 0.8, 4.8, 'ZAR', 'JSE Top 40'],
  ['KEN', '404', 'KE', 'Kenya', 'Africa', -0.02, 37.9, 55, 2000, 20.0, 29, 50.2, 40, 40, 7, 38.7, 5.0, 4.5, 'KES', 'NSE 20'],
  ['MAR', '504', 'MA', 'Morocco', 'Africa', 31.8, -7.1, 37.8, 3700, 29.5, 65, 50.2, 90, 75, 18, 39.5, 3.0, 2.0, 'MAD', 'MASI'],
  ['ETH', '231', 'ET', 'Ethiopia', 'Africa', 9.1, 40.5, 126, 1300, 19.5, 23, 50.0, 20, 25, 8, 35.0, 6.5, 24, 'ETB', 'ESX Composite'],
  ['GHA', '288', 'GH', 'Ghana', 'Africa', 7.9, -1.0, 34, 2200, 21.5, 59, 50.1, 70, 55, 18, 43.5, 3.5, 21, 'GHS', 'GSE-CI'],
  ['IND', '356', 'IN', 'India', 'South Asia', 21.0, 78.0, 1428, 2500, 28.4, 36, 48.4, 52, 55, 30, 32.8, 6.8, 4.9, 'INR', 'Nifty 50'],
  ['PAK', '586', 'PK', 'Pakistan', 'South Asia', 30.4, 69.3, 240, 1500, 20.6, 38, 49.4, 33, 40, 12, 29.6, 2.5, 11, 'PKR', 'KSE-100'],
  ['BGD', '050', 'BD', 'Bangladesh', 'South Asia', 23.7, 90.4, 173, 2650, 27.6, 40, 50.5, 39, 41, 23, 32.4, 5.5, 9.5, 'BDT', 'DSEX'],
  ['LKA', '144', 'LK', 'Sri Lanka', 'South Asia', 7.9, 80.8, 22, 3800, 33.7, 19, 51.6, 50, 52, 21, 39.3, 3.0, 2.5, 'LKR', 'CSE ASPI'],
  ['CHN', '156', 'CN', 'China', 'East Asia', 35.9, 104.2, 1410, 12600, 39.0, 66, 48.8, 77, 72, 60, 37.1, 4.8, 0.4, 'CNY', 'CSI 300'],
  ['JPN', '392', 'JP', 'Japan', 'East Asia', 36.2, 138.3, 124, 33800, 48.6, 92, 51.2, 87, 82, 65, 32.9, 0.6, 2.7, 'JPY', 'Nikkei 225'],
  ['KOR', '410', 'KR', 'South Korea', 'East Asia', 35.9, 127.8, 51.7, 33100, 44.5, 81, 50.0, 97, 95, 70, 31.4, 2.2, 2.3, 'KRW', 'KOSPI'],
  ['IDN', '360', 'ID', 'Indonesia', 'Southeast Asia', -2.5, 118.0, 278, 4900, 29.7, 58, 49.7, 69, 68, 36, 38.3, 5.0, 2.8, 'IDR', 'IDX Composite'],
  ['VNM', '704', 'VN', 'Vietnam', 'Southeast Asia', 14.1, 108.3, 99, 4300, 32.5, 39, 50.3, 79, 73, 29, 36.1, 6.2, 3.5, 'VND', 'VN-Index'],
  ['THA', '764', 'TH', 'Thailand', 'Southeast Asia', 15.9, 101.0, 72, 7200, 40.0, 53, 51.2, 88, 78, 49, 34.9, 2.5, 0.8, 'THB', 'SET Index'],
  ['MYS', '458', 'MY', 'Malaysia', 'Southeast Asia', 4.2, 102.0, 34, 11600, 30.5, 78, 48.4, 97, 90, 43, 41.2, 4.2, 2.3, 'MYR', 'FTSE Bursa KLCI'],
  ['PHL', '608', 'PH', 'Philippines', 'Southeast Asia', 12.9, 121.8, 117, 3700, 25.7, 48, 49.7, 75, 70, 35, 40.7, 5.7, 3.8, 'PHP', 'PSEi'],
  ['SGP', '702', 'SG', 'Singapore', 'Southeast Asia', 1.35, 103.8, 5.9, 84700, 42.2, 100, 50.0, 96, 94, 59, 45.9, 2.8, 2.5, 'SGD', 'STI'],
  ['AUS', '036', 'AU', 'Australia', 'Oceania', -25.3, 133.8, 26.6, 64700, 38.4, 86, 50.4, 96, 88, 46, 34.3, 1.6, 3.5, 'AUD', 'S&P/ASX 200'],
  ['NZL', '554', 'NZ', 'New Zealand', 'Oceania', -41.0, 174.0, 5.2, 48500, 37.9, 87, 50.5, 95, 87, 40, 36.2, 0.8, 3.2, 'NZD', 'S&P/NZX 50'],
];

/** Fields replaced by real figures, and where each one comes from. */
const REAL_FIELDS = {
  populationM: 'populationM',
  gdpPerCapita: 'gdpPerCapita',
  urbanPct: 'urbanPct',
  femalePct: 'femalePct',
  internetPct: 'internetPct',
  gini: 'gini',
  unemploymentPct: 'unemploymentPct',
};

function applyReference(c) {
  const v = REFERENCE.values?.[c.iso3];
  const y = REFERENCE.years?.[c.iso3] || {};
  const sources = {};
  if (!v) return { ...c, sources };
  for (const [field, key] of Object.entries(REAL_FIELDS)) {
    if (Number.isFinite(v[key])) { c[field] = v[key]; sources[field] = { by: 'World Bank', year: y[key] }; }
  }
  // Growth and inflation: the IMF's figure for the current year (a forecast),
  // falling back to the World Bank's latest actual.
  for (const [field, imf, wb] of [['baseGrowth', 'imfGrowth', 'wbGrowth'], ['baseInflation', 'imfInflation', 'wbInflation']]) {
    if (Number.isFinite(v[imf])) { c[field] = v[imf]; sources[field] = { by: 'IMF', year: y[imf] }; }
    else if (Number.isFinite(v[wb])) { c[field] = v[wb]; sources[field] = { by: 'World Bank', year: y[wb] }; }
  }
  // Keep the simulation stable in deflation or hyperinflation.
  c.baseInflation = Math.min(Math.max(c.baseInflation, -0.5), 150);
  return { ...c, sources };
}

export const REFERENCE_DATE = REFERENCE.fetchedAt || null;

export const COUNTRIES = ROWS.map((r) => applyReference({
  iso3: r[0],
  numericId: r[1],
  iso2: r[2],
  name: r[3],
  region: r[4],
  lat: r[5],
  lng: r[6],
  populationM: r[7],
  gdpPerCapita: r[8],
  medianAge: r[9],
  urbanPct: r[10],
  femalePct: r[11],
  internetPct: r[12],
  smartphonePct: r[13],
  tertiaryPct: r[14],
  gini: r[15],
  baseGrowth: r[16],
  baseInflation: r[17],
  currency: r[18],
  stockIndex: r[19],
  unemploymentPct: null,
}));

export const COUNTRY_BY_ISO3 = Object.fromEntries(COUNTRIES.map((c) => [c.iso3, c]));
export const COUNTRY_BY_NUMERIC = Object.fromEntries(COUNTRIES.map((c) => [c.numericId, c]));

export const REGIONS = [
  'North America',
  'Latin America',
  'Europe',
  'Middle East',
  'Africa',
  'South Asia',
  'East Asia',
  'Southeast Asia',
  'Oceania',
];

export function flagEmoji(iso2) {
  return iso2.toUpperCase().replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}
