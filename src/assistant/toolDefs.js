/**
 * Tools the assistant can call. They run in the user's browser (src/assistant/tools.js),
 * where the live dashboard state is, and the definitions are sent by the alert server
 * (server/src/chat.js) so a client can't change them.
 */
const TABS = ['overview', 'weather', 'routes', 'sectors', 'demographics', 'compare', 'alerts'];
const METRICS = ['growth', 'spending', 'stock', 'inflation', 'demand'];
const SECTORS = ['all', 'technology', 'energy', 'retail', 'fmcg', 'healthcare', 'realestate', 'finance', 'agriculture'];
const REGIONS = ['all', 'North America', 'Latin America', 'Europe', 'Middle East', 'Africa', 'South Asia', 'East Asia', 'Southeast Asia', 'Oceania'];
const WEATHER_TYPES = ['all', 'heatwave', 'drought', 'flood', 'storm', 'cyclone', 'snow'];
const MODES = ['road', 'sea', 'air', 'rail'];

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export const TOOL_DEFS = [
  {
    name: 'get_app_state',
    description: 'What the user is looking at right now: open tab, map metric and filters, selected country/city/weather event, live or replay status, active alert counts, phone-alert status, watchlist and saved routes. Call this when the question depends on what is on screen ("what am I looking at", "why is this red").',
    input_schema: obj({}),
  },
  {
    name: 'get_market_overview',
    description: 'Live market summary for the world or one region: global sentiment score, top gaining and declining regions, best and worst countries by stock-index return over the selected time window, and sector growth. Use for "what is happening in the markets", "which countries are doing best".',
    input_schema: obj({ region: { type: 'string', enum: REGIONS, description: 'Region to summarise; "all" for the world.' } }),
  },
  {
    name: 'get_country',
    description: 'Live detail for one country: growth, inflation, consumer spending, stock index and currency moves, consumer confidence, sectors ranked by growth, active alerts, weather risks and key demographics.',
    input_schema: obj({ country: { type: 'string', description: 'Country name or ISO3 code, e.g. "Pakistan" or "PAK".' } }, ['country']),
  },
  {
    name: 'get_alerts',
    description: 'Recent alerts from the alert feed, newest first, with severity, place, metric and why it matters.',
    input_schema: obj({
      category: { type: 'string', enum: ['all', 'market', 'weather', 'route', 'custom'] },
      severity: { type: 'string', enum: ['all', 'watch', 'warning', 'critical'], description: 'Minimum severity.' },
      limit: { type: 'integer', minimum: 1, maximum: 20 },
    }),
  },
  {
    name: 'get_weather',
    description: 'Weather events that are forecast or under way, with dates, confidence, impact score and the sectors and commodities they are expected to move.',
    input_schema: obj({
      type: { type: 'string', enum: WEATHER_TYPES },
      region: { type: 'string', enum: REGIONS },
      country: { type: 'string', description: 'Optional country name or ISO3 code.' },
    }),
  },
  {
    name: 'get_commodities',
    description: 'Commodity prices (wheat, corn, rice, cotton, coffee, cocoa, sugar, palm oil, Brent crude, natural gas, container freight) with 7- and 30-day change and the expected push from current weather.',
    input_schema: obj({}),
  },
  {
    name: 'get_demographics',
    description: 'Demographic profile of a country (population, median age, age groups, urban share, income brackets, internet and smartphone use) plus how demographics drive spending in its region.',
    input_schema: obj({ country: { type: 'string', description: 'Country name or ISO3 code.' } }, ['country']),
  },
  {
    name: 'plan_route',
    description: 'Plan a shipment in the Smart Route Planner and show it to the user (opens the Routes tab). Returns the recommended route, alternatives and routes to avoid with time, distance, cost, delay risk and reasons.',
    input_schema: obj({
      from: { type: 'string', description: 'Origin city, port or border crossing, e.g. "Karachi".' },
      to: { type: 'string', description: 'Destination, e.g. "Dubai".' },
      mode: { type: 'string', enum: MODES },
    }, ['from', 'to', 'mode']),
  },
  {
    name: 'open_view',
    description: 'Take the user somewhere in the app and/or change what the map shows. Use when the user asks where something is or asks to see something. Only set the fields you need.',
    input_schema: obj({
      tab: { type: 'string', enum: TABS, description: 'overview = live map, alert feed, sector tracker.' },
      country: { type: 'string', description: 'Open this country\'s detail panel on the map.' },
      metric: { type: 'string', enum: METRICS, description: 'Map heatmap metric.' },
      sector: { type: 'string', enum: SECTORS },
      region: { type: 'string', enum: REGIONS },
      range: { type: 'string', enum: ['30d', '6m', '1y'] },
      weather_layer: { type: 'boolean' },
      logistics_layer: { type: 'boolean', description: 'Avoid zones on the main map.' },
      weather_type: { type: 'string', enum: WEATHER_TYPES },
    }),
  },
];

export const TOOL_NAMES = new Set(TOOL_DEFS.map((t) => t.name));

/** Minimal runtime check of a parsed tool input against its schema (streamed inputs are not validated by the API). */
export function validateToolInput(name, input) {
  const def = TOOL_DEFS.find((t) => t.name === name);
  if (!def) return `Unknown tool ${name}`;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'Input must be an object';
  const { properties, required } = def.input_schema;
  for (const key of required) if (input[key] == null || input[key] === '') return `Missing ${key}`;
  for (const [key, value] of Object.entries(input)) {
    const p = properties[key];
    if (!p) return `Unexpected field ${key}`;
    if (p.enum && !p.enum.includes(value)) return `${key} must be one of ${p.enum.join(', ')}`;
    if (p.type === 'string' && typeof value !== 'string') return `${key} must be a string`;
    if (p.type === 'boolean' && typeof value !== 'boolean') return `${key} must be true or false`;
    if (p.type === 'integer' && !Number.isInteger(value)) return `${key} must be an integer`;
  }
  return null;
}
