/**
 * All onboarding and in-app help text, in one place so it's easy to edit.
 * Style: plain, friendly words; each instruction under 20 words.
 */
export const WELCOME = {
  dialogLabel: 'Welcome to Global Market Pulse',
  skip: 'Skip',
  next: 'Next',
  back: 'Back',
  start: 'Show me around',
  explore: 'Explore on my own',
  slides: [
    { art: 'map', title: 'See markets move, live', text: 'Follow 45 countries on one map that updates every minute.' },
    { art: 'alert', title: 'Hear about it first', text: 'Get an alert on your phone when something big changes, even with the app closed.' },
    { art: 'weather', title: 'Weather and shipping, together', text: 'See which storms move prices, and the safest way to ship.' },
    { art: 'ask', title: 'Just ask', text: 'Not sure where something is? Ask the AI helper and it takes you there.' },
  ],
};

/**
 * Tour steps. `target` matches a data-tour="…" attribute in the dashboard.
 * Steps whose target isn't on screen (e.g. hidden on a small phone) are skipped.
 */
export const TOUR = {
  label: 'Quick tour',
  next: 'Next',
  back: 'Back',
  done: 'Finish',
  skip: 'Skip tour',
  stepOf: (i, n) => `Step ${i} of ${n}`,
  steps: [
    { target: 'map', title: 'This is the live map', text: 'Each country’s colour shows how its market is doing. Tap one for details. Switch to “Weather map” above it to see temperature, rain and storms.' },
    { target: 'tabs', title: 'Everything has a tab', text: 'Switch between the map, weather, routes, alerts and more.' },
    { target: 'search', title: 'Find anything fast', text: 'Search for any country, city or sector. On a computer, press / to jump here.' },
    { target: 'watchlist', title: 'Your watchlist', text: 'Star countries you care about. They appear here, and alerts can follow only them.' },
    { target: 'alerts', title: 'Your alerts', text: 'New alerts show up here. Red means act now, amber means keep an eye on it.' },
    { target: 'ask', title: 'Need help? Ask', text: 'Type a question like “Fastest way to ship from Karachi to Dubai?”' },
  ],
};

export const CHECKLIST = {
  title: 'Get started',
  subtitle: (done, total) => `${done} of ${total} done`,
  hide: 'Hide checklist',
  takeTour: 'Take the 1-minute tour',
  celebrateTitle: 'You’re all set!',
  celebrateText: 'You’ve tried every key feature. The Help page is always there if you need it.',
  items: [
    { id: 'country', label: 'Open a country’s details', hint: 'Tap any country on the map.', tab: 'overview' },
    { id: 'watch', label: 'Star a country', hint: 'Tap the ☆ in a country’s details.', tab: 'overview' },
    { id: 'alerts', label: 'Turn on phone alerts', hint: 'Open Alerts and tap “Turn on phone alerts”.', tab: 'alerts' },
    { id: 'route', label: 'Plan a shipping route', hint: 'Open Routes and pick two places.', tab: 'routes' },
    { id: 'ask', label: 'Ask the AI helper a question', hint: 'Tap Ask AI and type anything.', tab: null },
  ],
};

/** Shown before the browser's own "Allow notifications?" prompt. */
export const PERMISSION = {
  title: 'Turn on phone alerts?',
  text: 'We’ll only notify you about big changes in the markets, weather and routes you care about.',
  points: ['You choose how serious an alert must be.', 'Turn them off any time in the Alerts tab.', 'No ads, no marketing messages.'],
  next: 'Your browser will now ask for permission. Tap “Allow”.',
  allow: 'Turn on alerts',
  later: 'Not now',
};

/** Short “?” tips on harder features (card title → tip). */
export const TIPS = {
  map: 'Colours compare countries. Green is better, red is worse. Pulsing rings mean fast change. Weather is on the Weather map.',
  weatherMap: 'Real weather from Open-Meteo. Pick one layer at a time: temperature, rain, wind or clouds. Bold chips are real warnings in the next 7 days. Outlined areas are simulated market scenarios. Point at the map (or tap it) to read the values there.',
  alertFeed: 'Green = Watch, amber = Warning, red = Critical. Tap an alert to see where it happened.',
  weather: 'Impact score from 0 to 10: Low, Medium, High or Severe. It estimates how much prices may move.',
  routeCompare: 'Delay risk is the chance your shipment is late. Routes to avoid pass through storms, strikes or closures.',
  avoidZones: 'Places to steer clear of right now. Red is the most serious.',
  customAlert: 'Pick a country, a measure and a limit. We alert you when it’s crossed.',
  phoneAlerts: 'Works on Android and computers in the browser. On iPhone, add the app to your Home Screen first.',
};

/** Friendlier empty screens. */
export const EMPTY = {
  savedRoutes: 'No saved routes yet. Plan a route above, then tap “Save current”.',
  customRules: 'No custom alerts yet. Create one on the left to watch a country your way.',
  alertLog: 'No alerts yet. They appear here as markets move. Check back in a minute.',
  alertFeed: 'No alerts match these filters. Try “All” to see everything.',
  weather: 'No weather events match these filters. Try another event type or “All”.',
  watchlistCountries: 'Nothing starred yet. Open a country and tap ☆ to follow it.',
};

export const HELP_MENU = {
  button: 'Help',
  replay: 'Replay the tour',
  welcome: 'Show the welcome screens',
  guides: 'Help and guides',
  checklist: 'Show the checklist',
};
