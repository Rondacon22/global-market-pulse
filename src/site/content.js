/**
 * Website copy that more than one page (and the site search) uses.
 * Every number here is a real product fact (counted from src/data).
 */
export const NAV = [
  { to: '/features', label: 'Features' },
  { to: '/use-cases', label: 'Use cases' },
  { to: '/insights', label: 'Insights' },
  { to: '/about', label: 'About' },
  { to: '/help', label: 'Help' },
  { to: '/contact', label: 'Contact' },
];

export const STATS = [
  { value: 45, label: 'economies tracked', detail: 'across 9 regions' },
  { value: 37, label: 'financial hubs', detail: 'pinned on the live map' },
  { value: 38, label: 'weather regions', detail: 'with 7-day forecasts' },
  { value: 11, label: 'commodities', detail: 'priced against weather' },
  { value: 80, label: 'route locations', suffix: '+', detail: 'by road, sea, air and rail' },
];

export const FEATURES = [
  {
    id: 'live-map',
    tab: '/app',
    title: 'Live world map',
    summary: 'A heatmap of 45 countries you can colour by growth, consumer spending, stock performance, inflation or demand in any of 8 sectors.',
    points: ['37 city pins with pulsing rings on fast movers', 'Places with alerts flash amber or red', 'Replay the last 30 days, 6 months or a year with the time slider', 'Colour-blind-safe palette option'],
  },
  {
    id: 'alerts',
    tab: '/app/alerts',
    title: 'Smart alerts and phone push',
    summary: 'Seven built-in rules and your own custom ones, graded Watch, Warning and Critical, delivered in the app and to your phone even when it is closed.',
    points: ['Index drops and surges, inflation spikes, devaluations, confidence and supply-chain stress', 'Custom rules such as “Pakistan’s retail sector falls below 2% growth”', 'Web Push on Android, iPhone (iOS 16.4+) and desktop', 'History log with filters and CSV export'],
  },
  {
    id: 'weather',
    tab: '/app/weather',
    title: 'Weather and market impact',
    summary: 'Heatwaves, droughts, floods, storms, snow and cyclones across 38 market-moving regions, with an estimate of which sectors and prices each event moves.',
    points: ['Current conditions and 7-day forecasts', 'Impact scored Low, Medium, High or Severe, with confidence', 'Commodity board for 11 commodities', 'Plain-language explanation for every event'],
  },
  {
    id: 'routes',
    tab: '/app/routes',
    title: 'Smart route planner',
    summary: 'Fastest and safest routes between more than 80 cities, ports, borders and airports, re-checked every minute against storms, strikes, congestion and conflict.',
    points: ['A recommended route, up to two alternatives and routes to avoid', 'Time, distance, delay risk and cost per 40-ft container', 'Saved routes with re-routing alerts', 'Avoid-zones layer, colour-coded by severity'],
  },
  {
    id: 'assistant',
    tab: '/app',
    title: 'Free AI assistant',
    summary: 'Ask in plain words. It answers from the live data on your screen and takes you to the right tab, country, route or map layer.',
    points: ['“Which markets are falling in Europe?”', '“Fastest way to ship from Karachi to Dubai”', 'Runs on a free daily allowance, so nothing is billed', '30 questions per visitor per hour'],
  },
  {
    id: 'sectors',
    tab: '/app/sectors',
    title: 'Sectors and trends',
    summary: 'Track 8 sectors with trend arrows and sparklines, see what is trending now, and compare regions with best and worst country leaderboards.',
    points: ['Sector tracker with weekly change', '“Trending now”: products, industries and behaviours', 'Regional line charts and sector bars', 'Export any card as PNG or CSV'],
  },
  {
    id: 'demographics',
    tab: '/app/demographics',
    title: 'Demographics',
    summary: 'Population pyramids, income, education, urban share and digital adoption for every country, filtered by age group, income and gender.',
    points: ['Bubble chart of demographics against spending', 'E-commerce use by age', 'Insights like “Youth 18–34 drive X% of e-commerce growth”', 'Region and focus-country filters'],
  },
  {
    id: 'compare',
    tab: '/app/compare',
    title: 'Compare countries',
    summary: 'Put 2 to 4 countries side by side: stock index and FX rebased to 100, growth, inflation, spending, confidence and sectors.',
    points: ['Overlaid time series', 'Key-metric table', 'Grouped sector bars', 'Each country keeps its colour'],
  },
];

export const USE_CASES = [
  {
    id: 'analysts',
    who: 'Market analysts',
    goal: 'Spot which economies are turning before the weekly report.',
    steps: ['Colour the map by stock performance and set the time slider to 30 days.', 'Open the countries that pulse and read the trend summary in the detail panel.', 'Star the ones that matter so the watchlist and phone alerts follow them.'],
    outcome: 'A short list of markets to watch, with the alerts set up to follow them.',
    cta: { to: '/app', label: 'Open the live map' },
  },
  {
    id: 'students',
    who: 'Students and educators',
    goal: 'Show how inflation, currencies and sentiment affect each other.',
    steps: ['Pick a country in the Scenario lab and inject a devaluation shock.', 'Watch the alerts, FX and inflation series react over the next sessions.', 'Compare it with a neighbour in the Compare tab and export the chart as PNG.'],
    outcome: 'A safe, repeatable classroom example, because the data is simulated.',
    cta: { to: '/app/compare', label: 'Open Compare' },
  },
  {
    id: 'logistics',
    who: 'Supply-chain and logistics planners',
    goal: 'Get a container from Shanghai to Rotterdam with the least delay risk.',
    steps: ['Plan the route by sea and compare the recommended option with the alternatives.', 'Check the avoid list for storms, strikes or port congestion on the way.', 'Save the route to get a re-routing alert if conditions change.'],
    outcome: 'A route you can defend, plus an alert the moment it stops being the best one.',
    cta: { to: '/app/routes', label: 'Open the route planner' },
  },
  {
    id: 'buyers',
    who: 'Commodity and retail buyers',
    goal: 'Know when weather is likely to move the price of what you buy.',
    steps: ['Open the Weather tab and filter by the event types that affect you.', 'Read the impact score and the expected price range for each commodity.', 'Add a custom alert for the countries you source from.'],
    outcome: 'Early warning on price moves, with a plain-language reason for each.',
    cta: { to: '/app/weather', label: 'Open Weather' },
  },
];

export const SOURCES = ['World Bank', 'IMF DataMapper', 'Alpha Vantage', 'Finnhub', 'News API', 'OpenWeatherMap', 'Tomorrow.io', 'NOAA', 'Google Maps', 'Mapbox', 'MarineTraffic', 'FlightAware'];

export const FAQ = [
  {
    q: 'Is the data real?',
    a: 'Partly. Each country’s official figures (GDP growth and inflation forecasts, unemployment, population, income) are real, from the World Bank and the IMF, and refresh every week. The Weather map shows real weather and 7-day forecasts from Open-Meteo. The live market moves, the storms used for price forecasts (“market scenarios”) and the shipping data are simulated around those real figures. Nothing on this site is investment advice.',
  },
  {
    q: 'Why does everyone see the same market?',
    a: 'The simulation is deterministic and tied to a shared one-minute clock. The alert server and every browser calculate the same numbers, so the alert on your phone matches what you see on screen.',
  },
  {
    q: 'Does it cost anything?',
    a: 'No. The site, the alert server and the AI assistant all run on free plans. If the AI assistant’s free daily allowance runs out, it pauses until 00:00 UTC instead of charging anything.',
  },
  {
    q: 'How do phone notifications work?',
    a: 'Open the Alerts tab and turn on phone alerts. On Android and desktop this works in the browser. On iPhone or iPad (iOS 16.4 or later), add the site to your home screen first. Alerts arrive even when the app is closed.',
  },
  {
    q: 'Can I reach you on WhatsApp?',
    a: 'Yes. On the contact form, choose WhatsApp as your contact method and add your number, and we’ll message you. A person replies Monday to Friday, 9:00–18:00 Pakistan time.',
  },
  {
    q: 'What do you do with my data?',
    a: 'The dashboard keeps your watchlist and settings in your own browser. If you create an account, the server also keeps them, with your username and a hashed password, so they follow you between devices. If you turn on phone alerts, the server stores your device’s push address and your alert rules, nothing else. Contact messages and newsletter emails are only used to reply to you.',
  },
  {
    q: 'Do I need an account?',
    a: 'No. Everything works without one, and your watchlist and settings are saved in your browser. Create a free account (the person icon at the top right of the dashboard) if you want your watchlist, custom alerts, saved routes and settings on your phone and computer. It needs only a username and password, no email. Keep the recovery code you get when you sign up: it is how you set a new password if you forget yours.',
  },
  {
    q: 'Can I connect my own data?',
    a: 'Yes. The code is open and every data source sits behind an adapter in src/services/adapters. The interface only depends on the shape of the data, so a real provider can fill the same shape.',
  },
];
