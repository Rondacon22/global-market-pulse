/**
 * Page titles, meta descriptions and breadcrumb labels for every URL.
 * Shared by the app (document.title on navigation) and scripts/prerender.mjs,
 * which writes a static copy of index.html per page so crawlers and link
 * previews see the right title and description without running JavaScript.
 */
export const SITE_NAME = 'Global Market Pulse';
// Each copy of the site names its own address (set by the deploy workflow);
// the GitHub Pages address is the fallback.
const ENV_SITE_URL = (typeof process !== 'undefined' && process.env?.VITE_SITE_URL) || (import.meta.env ? import.meta.env.VITE_SITE_URL : '');
export const SITE_URL = (ENV_SITE_URL || 'https://globalmarketpulse.pages.dev').replace(/\/$/, '');

export const PAGES = {
  '/': {
    label: 'Home',
    title: 'Global Market Pulse — Live market, weather and logistics intelligence',
    description: 'Track 45 economies in real time: a live world heatmap, smart alerts on your phone, weather impact on prices, a route planner and a free AI assistant.',
  },
  '/features': {
    label: 'Features',
    title: 'Features — Live map, alerts, weather, routes and AI | Global Market Pulse',
    description: 'Everything in the dashboard: live heatmap, smart alerts and phone push, weather and commodity impact, smart route planner, demographics, sector trends and comparisons.',
  },
  '/use-cases': {
    label: 'Use cases',
    title: 'Use cases — For analysts, students and supply-chain teams | Global Market Pulse',
    description: 'Example workflows for market analysts, students and educators, logistics planners and commodity buyers, with direct links into the live dashboard.',
  },
  '/insights': {
    label: 'Insights',
    title: 'Live market brief — Movers, alerts and risks today | Global Market Pulse',
    description: 'A plain-language brief generated from the live simulation each minute: biggest movers, active alerts, weather risks and disrupted trade lanes.',
  },
  '/about': {
    label: 'About',
    title: 'About and methodology — How the data works | Global Market Pulse',
    description: 'Why Global Market Pulse exists, how the deterministic market simulation works, which data sources it can connect to, privacy, and answers to common questions.',
  },
  '/contact': {
    label: 'Contact',
    title: 'Contact — Send us a message | Global Market Pulse',
    description: 'Questions, feedback or partnership ideas? Send a message through the contact form and we will reply by email or WhatsApp, as soon as possible.',
  },
  '/help': {
    label: 'Help',
    title: 'Help and guides — How to use the dashboard | Global Market Pulse',
    description: 'Short step-by-step guides: read the live map, get phone alerts, check weather impact, plan a route, ask the AI helper, and install the app.',
  },
  '/privacy': {
    label: 'Privacy',
    title: 'Privacy policy | Global Market Pulse',
    description: 'What Global Market Pulse stores, where and why: no ads, no tracking cookies, no selling of data, and how to delete what you gave us.',
  },
  '/terms': {
    label: 'Terms',
    title: 'Terms of use | Global Market Pulse',
    description: 'The simple terms for using Global Market Pulse: simulated market data, not financial advice, fair use and availability.',
  },
  '/inbox': {
    label: 'Inbox',
    title: 'Inbox | Global Market Pulse',
    description: 'Private inbox for the site owner.',
    noindex: true,
  },
};

/** Dashboard sections, each with its own URL (/app, /app/weather, …). */
export const APP_TABS = [
  { id: 'overview', path: '/app', label: 'Live map', title: 'Live map — Dashboard | Global Market Pulse', description: 'Interactive world heatmap of growth, spending, stocks, inflation and sector demand across 45 countries and 37 hubs, updated every minute.' },
  { id: 'weather', path: '/app/weather', label: 'Weather', title: 'Weather and market impact — Dashboard | Global Market Pulse', description: 'Weather events across 38 regions and their estimated effect on sectors, prices and 11 commodities.' },
  { id: 'routes', path: '/app/routes', label: 'Routes', title: 'Smart route planner — Dashboard | Global Market Pulse', description: 'Fastest and safest road, sea, air and rail routes between more than 80 places, with live disruptions and re-routing alerts.' },
  { id: 'sectors', path: '/app/sectors', label: 'Sectors & trends', title: 'Sectors and trends — Dashboard | Global Market Pulse', description: 'Growth of eight sectors, trending products and behaviours, regional charts and country leaderboards.' },
  { id: 'demographics', path: '/app/demographics', label: 'Demographics', title: 'Demographics — Dashboard | Global Market Pulse', description: 'Population pyramids, income, education, digital adoption and spending by country, age and gender.' },
  { id: 'compare', path: '/app/compare', label: 'Compare', title: 'Compare countries — Dashboard | Global Market Pulse', description: 'Compare two to four countries side by side: stock index, FX, growth, inflation, spending and sectors.' },
  { id: 'alerts', path: '/app/alerts', label: 'Alerts', title: 'Alerts — Dashboard | Global Market Pulse', description: 'Live alert feed, history, custom rules and phone notifications for market, weather and route events.' },
];
export const TAB_BY_ID = Object.fromEntries(APP_TABS.map((t) => [t.id, t]));
export const TAB_BY_PATH = Object.fromEntries(APP_TABS.map((t) => [t.path, t]));

export const NOT_FOUND = {
  label: 'Page not found',
  title: 'Page not found | Global Market Pulse',
  description: 'The page you were looking for does not exist.',
  noindex: true,
};

export function metaFor(path) {
  return PAGES[path] || TAB_BY_PATH[path] || NOT_FOUND;
}
