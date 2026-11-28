/**
 * Demographic models. Inputs are the headline World Bank-style indicators in
 * countries.js; outputs are modelled breakdowns (pyramid, income brackets,
 * education, adoption by age) used to link demographics to market behaviour.
 */
import { COUNTRIES } from '../data/countries';
import { clamp } from './rng';

export const AGE_BANDS = Array.from({ length: 17 }, (_, i) => (i === 16 ? '80+' : `${i * 5}–${i * 5 + 4}`));
export const AGE_GROUPS = [
  { id: 'all', label: 'All ages' },
  { id: '0-17', label: '0–17', from: 0, to: 17 },
  { id: '18-34', label: '18–34', from: 18, to: 34 },
  { id: '35-54', label: '35–54', from: 35, to: 54 },
  { id: '55+', label: '55+', from: 55, to: 120 },
];
export const INCOME_BRACKETS = [
  { id: 'low', label: 'Low (<$1.5k)', max: 1500 },
  { id: 'lowerMiddle', label: 'Lower-mid ($1.5k–6k)', max: 6000 },
  { id: 'upperMiddle', label: 'Upper-mid ($6k–20k)', max: 20000 },
  { id: 'high', label: 'High (>$20k)', max: Infinity },
];
export const GENDERS = [
  { id: 'all', label: 'All' },
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
];

const cache = new Map();

function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
function normInv(p) {
  // Acklam's approximation is overkill here; bisection is plenty fast for a few calls.
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function ageDensity(meta) {
  const L = 70 + 14 * clamp((Math.log10(meta.gdpPerCapita) - 3) / 1.9, 0, 1);
  const survival = (a) => Math.exp(-((a / L) ** 6));
  const dens = (r) => Array.from({ length: 101 }, (_, a) => Math.exp(-r * a) * survival(a));
  const medianOf = (d) => {
    const total = d.reduce((x, y) => x + y, 0);
    let acc = 0;
    for (let a = 0; a < d.length; a += 1) {
      acc += d[a];
      if (acc >= total / 2) return a;
    }
    return 50;
  };
  let lo = -0.05;
  let hi = 0.09;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (medianOf(dens(mid)) > meta.medianAge) lo = mid; else hi = mid;
  }
  const d = dens((lo + hi) / 2);
  const total = d.reduce((x, y) => x + y, 0);
  return d.map((v) => v / total);
}

export function countryDemographics(iso3) {
  if (cache.has(iso3)) return cache.get(iso3);
  const meta = COUNTRIES.find((c) => c.iso3 === iso3);
  const d = ageDensity(meta);
  const fem = meta.femalePct / 100;

  const pyramid = AGE_BANDS.map((band, i) => {
    const from = i * 5;
    const to = i === 16 ? 100 : from + 4;
    let share = 0;
    for (let a = from; a <= to; a += 1) share += d[a];
    const femRatio = clamp(fem + (from - 40) * 0.0016, 0.25, 0.68);
    return {
      band,
      male: share * (1 - femRatio) * 100,
      female: share * femRatio * 100,
      from,
      to,
    };
  });

  const groupShare = (from, to) => {
    let s = 0;
    for (let a = from; a <= Math.min(to, 100); a += 1) s += d[a];
    return s * 100;
  };
  const ageGroups = AGE_GROUPS.filter((g) => g.id !== 'all').map((g) => ({ ...g, share: groupShare(g.from, g.to) }));

  // Income: lognormal with sigma from Gini, mean ~ household consumption per capita.
  const sigma = Math.SQRT2 * normInv((meta.gini / 100 + 1) / 2);
  const mean = meta.gdpPerCapita * 0.55;
  const mu = Math.log(mean) - (sigma * sigma) / 2;
  let prev = 0;
  const income = INCOME_BRACKETS.map((b) => {
    const cdf = b.max === Infinity ? 1 : normCdf((Math.log(b.max) - mu) / sigma);
    const share = (cdf - prev) * 100;
    prev = cdf;
    return { ...b, share };
  });

  const tertiary = meta.tertiaryPct * 0.72;
  const secondary = clamp(18 + 0.5 * meta.internetPct, 10, 68);
  const primary = Math.max(3, 100 - tertiary - secondary);
  const eduTotal = tertiary + secondary + primary;
  const education = [
    { id: 'primary', label: 'Primary or less', share: (primary / eduTotal) * 100 },
    { id: 'secondary', label: 'Secondary', share: (secondary / eduTotal) * 100 },
    { id: 'tertiary', label: 'Tertiary', share: (tertiary / eduTotal) * 100 },
  ];

  const developed = meta.gdpPerCapita > 25000;
  const adoptionByAge = {
    '0-17': clamp(meta.internetPct * 0.8, 5, 98),
    '18-34': clamp(meta.internetPct * 1.18, 5, 99),
    '35-54': clamp(meta.internetPct * 1.0, 5, 97),
    '55+': clamp(meta.internetPct * (developed ? 0.85 : 0.55), 3, 95),
  };

  const result = {
    meta,
    pyramid,
    ageGroups,
    income,
    education,
    adoptionByAge,
    urban: meta.urbanPct,
    rural: 100 - meta.urbanPct,
    female: meta.femalePct,
    male: 100 - meta.femalePct,
    internet: meta.internetPct,
    smartphone: meta.smartphonePct,
  };
  cache.set(iso3, result);
  return result;
}

const SPEND_WEIGHT = { '0-17': 0.25, '18-34': 1.35, '35-54': 1.0, '55+': 0.55 };

/** Share of e-commerce growth contributed by each age group (modelled). */
export function ecommerceContribution(isoList) {
  const totals = { '0-17': 0, '18-34': 0, '35-54': 0, '55+': 0 };
  isoList.forEach((iso) => {
    const d = countryDemographics(iso);
    d.ageGroups.forEach((g) => {
      totals[g.id] += d.meta.populationM * (g.share / 100) * (d.adoptionByAge[g.id] / 100) * SPEND_WEIGHT[g.id] * Math.sqrt(d.meta.gdpPerCapita);
    });
  });
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, (v / sum) * 100]));
}

function weighted(isoList, fn, weightFn = (m) => m.populationM) {
  let w = 0;
  let a = 0;
  isoList.forEach((iso) => {
    const d = countryDemographics(iso);
    const wt = weightFn(d.meta);
    a += fn(d) * wt;
    w += wt;
  });
  return w ? a / w : 0;
}

/** Plain-language insights linking demographics to market behaviour. */
export function demographicInsights(isoList, label, { ageGroup = '18-34', income = 'high', gender = 'female' } = {}) {
  if (!isoList.length) return [];
  const group = ageGroup === 'all' ? '18-34' : ageGroup;
  const groupLabel = { '0-17': 'Under-18s', '18-34': 'Youth 18–34', '35-54': 'Adults 35–54', '55+': 'Over-55s' }[group];
  const contrib = ecommerceContribution(isoList);
  const popShare = weighted(isoList, (d) => d.ageGroups.find((g) => g.id === group).share);

  const urban = weighted(isoList, (d) => d.urban);
  const urbanSpend = weighted(isoList, (d) => {
    const w = d.meta.gdpPerCapita < 15000 ? 2.1 : 1.3;
    return (d.urban * w) / (d.urban * w + (100 - d.urban)) * 100;
  });

  const smart = weighted(isoList, (d) => d.smartphone);
  const internet = weighted(isoList, (d) => d.internet);
  const mcommerce = clamp(smart * 0.82 - 4, 5, 90);

  const bracket = INCOME_BRACKETS.find((b) => b.id === (income === 'all' ? 'high' : income));
  const bracketPop = weighted(isoList, (d) => d.income.find((b) => b.id === bracket.id).share);
  const spendMultiplier = { low: 0.35, lowerMiddle: 0.8, upperMiddle: 1.6, high: 3.6 }[bracket.id];
  const bracketSpend = clamp((bracketPop * spendMultiplier) / (bracketPop * spendMultiplier + (100 - bracketPop)) * 100, 0.5, 97);

  const g = gender === 'all' ? 'female' : gender;
  const femaleShare = weighted(isoList, (d) => d.female);
  const genderGap = weighted(isoList, (d) => (d.meta.gdpPerCapita < 10000 ? 9 : 2));
  const newDigitalFemale = clamp(femaleShare + genderGap * 0.6 - 2, 20, 65);
  const newDigital = g === 'female' ? newDigitalFemale : 100 - newDigitalFemale;

  return [
    {
      id: 'youth',
      icon: 'Users',
      text: `${groupLabel} drive ${contrib[group].toFixed(0)}% of e-commerce growth in ${label}`,
      detail: `They are ${popShare.toFixed(0)}% of the population but adopt online shopping fastest.`,
      strength: contrib[group] - popShare,
    },
    {
      id: 'urban',
      icon: 'Building2',
      text: `Urban consumers (${urban.toFixed(0)}% of people) account for ~${urbanSpend.toFixed(0)}% of consumer spending in ${label}`,
      detail: 'City households earn more and have better access to modern retail.',
      strength: urbanSpend - urban,
    },
    {
      id: 'mobile',
      icon: 'Smartphone',
      text: `${smart.toFixed(0)}% smartphone penetration → ~${mcommerce.toFixed(0)}% of online orders are mobile-first in ${label}`,
      detail: `Internet penetration is ${internet.toFixed(0)}%; the gap to smartphone reach marks the next wave of first-time buyers.`,
      strength: mcommerce - 50,
    },
    {
      id: 'income',
      icon: 'Wallet',
      text: `${bracket.label.split(' (')[0]}-income earners (${bracketPop.toFixed(0)}% of people) hold ~${bracketSpend.toFixed(0)}% of discretionary spending in ${label}`,
      detail: 'Income brackets in annual USD per person, modelled from GDP per capita and Gini.',
      strength: bracketSpend - bracketPop,
    },
    {
      id: 'gender',
      icon: 'UserRound',
      text: `${g === 'female' ? 'Women' : 'Men'} account for ${newDigital.toFixed(0)}% of new digital-payment users in ${label}`,
      detail: 'Closing the gender gap in mobile ownership is a major driver of fintech adoption.',
      strength: newDigital - 50,
    },
  ];
}
