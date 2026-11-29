/**
 * Weather reference data: event types, commodities and weather zones.
 *
 * Zones are the agricultural, port, energy and industrial regions whose weather moves
 * markets. Each lists a simple climate profile (for simulated forecasts), the hazards it
 * faces by month, and the economic assets exposed to them (crops, ports, energy, factories).
 * Real forecasts can replace the simulated ones via src/services/adapters/weather.js.
 */

export const WEATHER_TYPES = {
  heatwave: { id: 'heatwave', label: 'Heatwave', icon: '🔥', color: '#f97316', dur: [3, 9], lead: [1, 4] },
  drought: { id: 'drought', label: 'Drought', icon: '🏜️', color: '#b45309', dur: [10, 22], lead: [3, 6] },
  flood: { id: 'flood', label: 'Flooding', icon: '🌊', color: '#3b82f6', dur: [3, 8], lead: [1, 3] },
  storm: { id: 'storm', label: 'Severe storm', icon: '⛈️', color: '#8b5cf6', dur: [1, 3], lead: [1, 2] },
  cyclone: { id: 'cyclone', label: 'Cyclone', icon: '🌀', color: '#ef4444', dur: [3, 6], lead: [2, 4] },
  snow: { id: 'snow', label: 'Snow & cold', icon: '❄️', color: '#7dd3fc', dur: [3, 9], lead: [2, 5] },
};
export const WEATHER_TYPE_LIST = Object.values(WEATHER_TYPES);

/** Commodities whose prices react to weather. `base` ≈ recent levels. */
export const COMMODITIES = [
  { id: 'wheat', name: 'Wheat', unit: '$/bu', base: 5.6, vol: 0.016, dp: 2 },
  { id: 'corn', name: 'Corn', unit: '$/bu', base: 4.3, vol: 0.014, dp: 2 },
  { id: 'rice', name: 'Rice', unit: '$/cwt', base: 15.2, vol: 0.009, dp: 2 },
  { id: 'cotton', name: 'Cotton', unit: '¢/lb', base: 68, vol: 0.013, dp: 1 },
  { id: 'coffee', name: 'Coffee', unit: '¢/lb', base: 240, vol: 0.02, dp: 1 },
  { id: 'cocoa', name: 'Cocoa', unit: '$/t', base: 7200, vol: 0.022, dp: 0 },
  { id: 'sugar', name: 'Sugar', unit: '¢/lb', base: 18.5, vol: 0.016, dp: 2 },
  { id: 'palmoil', name: 'Palm oil', unit: 'MYR/t', base: 4200, vol: 0.015, dp: 0 },
  { id: 'oil', name: 'Brent crude', unit: '$/bbl', base: 74, vol: 0.017, dp: 2 },
  { id: 'gas', name: 'Natural gas', unit: '€/MWh', base: 38, vol: 0.028, dp: 2 },
  { id: 'freight', name: 'Container freight', unit: '$/FEU', base: 2600, vol: 0.014, dp: 0 },
];
export const COMMODITY_BY_ID = Object.fromEntries(COMMODITIES.map((c) => [c.id, c]));

/** Main producing/exporting markets, used to list "markets likely affected". */
export const COMMODITY_MARKETS = {
  wheat: ['RUS', 'USA', 'CAN', 'AUS', 'ARG', 'FRA'],
  corn: ['USA', 'BRA', 'ARG', 'ZAF'],
  rice: ['IND', 'THA', 'VNM', 'PAK'],
  cotton: ['USA', 'IND', 'BRA', 'PAK', 'CHN'],
  coffee: ['BRA', 'VNM', 'ETH', 'IDN'],
  cocoa: ['GHA', 'NGA'],
  sugar: ['BRA', 'IND', 'THA'],
  palmoil: ['IDN', 'MYS'],
  oil: ['SAU', 'USA', 'RUS', 'ARE', 'NGA'],
  gas: ['QAT', 'USA', 'NLD', 'GBR'],
  freight: ['CHN', 'SGP', 'NLD', 'USA'],
};

const z = (id, name, iso3, lat, lng, radiusKm, climate, hazards, assets, extra = {}) => ({
  id, name, iso3, lat, lng, radiusKm, ...climate, hazards, assets, ...extra,
});
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * climate: tAvg (°C annual mean), tAmp (seasonal swing), wet (rainy months), rainWet/rainDry (mm/day)
 * hazards: { type: { m: [months], w: weight, label? } }
 * assets: crops[], port, electronics, oilgas, gasDemand, river, importer
 * cycloneFrom: [lat, lng] where storms form offshore; cycloneName: Typhoon / Hurricane / Cyclone
 */
export const WEATHER_ZONES = [
  z('punjab-pk', 'Punjab', 'PAK', 31.2, 72.8, 260, { tAvg: 24, tAmp: 10, wet: [7, 8, 9], rainWet: 6, rainDry: 0.6 },
    { heatwave: { m: [4, 5, 6], w: 3 }, flood: { m: [7, 8, 9], w: 2 }, drought: { m: [3, 4, 10, 11], w: 1 }, snow: { m: [12, 1], w: 0.6, label: 'Cold wave & fog' } },
    { crops: ['wheat', 'cotton', 'rice'], gasPower: true, importer: true }),
  z('sindh', 'Sindh', 'PAK', 25.9, 68.5, 230, { tAvg: 27, tAmp: 8, wet: [7, 8, 9], rainWet: 4, rainDry: 0.2 },
    { flood: { m: [7, 8, 9], w: 3, label: 'Monsoon flooding' }, heatwave: { m: [5, 6], w: 2 }, drought: { m: [11, 12, 1, 2, 3], w: 1 } },
    { crops: ['cotton', 'rice', 'sugar'], importer: true }),
  z('karachi', 'Karachi Port', 'PAK', 24.85, 67.0, 120, { tAvg: 26, tAmp: 6, wet: [7, 8], rainWet: 2.5, rainDry: 0.1 },
    { cyclone: { m: [5, 6, 10, 11], w: 2 }, heatwave: { m: [5, 6], w: 1 }, flood: { m: [7, 8], w: 1 } },
    { port: true, importer: true }, { cycloneFrom: [19.5, 64.0], cycloneName: 'Cyclone' }),
  z('punjab-in', 'Punjab & Haryana', 'IND', 30.4, 75.9, 220, { tAvg: 24, tAmp: 10, wet: [7, 8], rainWet: 6, rainDry: 0.5 },
    { heatwave: { m: [4, 5, 6], w: 3 }, flood: { m: [7, 8], w: 1 }, drought: { m: [3, 4, 10, 11], w: 1 } },
    { crops: ['wheat', 'rice', 'cotton'], gasPower: false }),
  z('mumbai', 'Mumbai & Konkan coast', 'IND', 19.08, 72.88, 160, { tAvg: 27.5, tAmp: 3, wet: [6, 7, 8, 9], rainWet: 20, rainDry: 0.3 },
    { flood: { m: [6, 7, 8, 9], w: 3, label: 'Monsoon flooding' }, cyclone: { m: [5, 6, 10, 11], w: 1.5 } },
    { port: true, crops: ['sugar', 'cotton'], importer: true }, { cycloneFrom: [15.5, 66.5], cycloneName: 'Cyclone' }),
  z('bengal', 'Bay of Bengal coast', 'BGD', 22.3, 89.8, 260, { tAvg: 26, tAmp: 5, wet: [6, 7, 8, 9], rainWet: 12, rainDry: 0.8 },
    { cyclone: { m: [4, 5, 10, 11, 12], w: 3 }, flood: { m: [6, 7, 8, 9], w: 2 } },
    { port: true, crops: ['rice'], garments: true, importer: true }, { cycloneFrom: [15.5, 88.5], cycloneName: 'Cyclone' }),
  z('shanghai', 'Shanghai & Yangtze Delta', 'CHN', 31.23, 121.47, 200, { tAvg: 17, tAmp: 12, wet: [6, 7, 8, 9], rainWet: 6, rainDry: 2 },
    { cyclone: { m: [7, 8, 9, 10], w: 3 }, heatwave: { m: [7, 8], w: 1.5 }, flood: { m: [6, 7], w: 1.5 }, snow: { m: [12, 1, 2], w: 0.5 } },
    { port: true, electronics: true }, { cycloneFrom: [24.5, 128.5], cycloneName: 'Typhoon' }),
  z('guangdong', 'Guangdong & Pearl River Delta', 'CHN', 22.8, 113.6, 180, { tAvg: 22.5, tAmp: 7, wet: [5, 6, 7, 8, 9], rainWet: 9, rainDry: 1.5 },
    { cyclone: { m: [6, 7, 8, 9, 10], w: 3 }, flood: { m: [5, 6], w: 1.5 } },
    { port: true, electronics: true }, { cycloneFrom: [17.5, 120.0], cycloneName: 'Typhoon' }),
  z('north-china', 'North China Plain', 'CHN', 36.5, 115.5, 300, { tAvg: 13, tAmp: 15, wet: [7, 8], rainWet: 5, rainDry: 0.5 },
    { heatwave: { m: [6, 7], w: 2 }, drought: { m: [3, 4, 5, 6], w: 2 }, snow: { m: [11, 12, 1, 2], w: 2, label: 'Cold wave' }, flood: { m: [7, 8], w: 1 } },
    { crops: ['wheat', 'corn'], gasDemand: true }),
  z('kanto', 'Tokyo & Kanto', 'JPN', 35.68, 139.7, 150, { tAvg: 16, tAmp: 11, wet: [6, 7, 8, 9], rainWet: 6, rainDry: 2.5 },
    { cyclone: { m: [8, 9, 10], w: 3 }, snow: { m: [1, 2], w: 1 }, heatwave: { m: [7, 8], w: 1 } },
    { port: true, electronics: true, gasDemand: true, importer: true }, { cycloneFrom: [26.0, 134.0], cycloneName: 'Typhoon' }),
  z('korea', 'Seoul & Gyeonggi', 'KOR', 37.4, 127.0, 150, { tAvg: 12.5, tAmp: 15, wet: [7, 8], rainWet: 8, rainDry: 1 },
    { cyclone: { m: [8, 9], w: 1.5 }, snow: { m: [12, 1, 2], w: 2, label: 'Cold wave' }, heatwave: { m: [7, 8], w: 1 }, flood: { m: [7, 8], w: 1 } },
    { electronics: true, port: true, gasDemand: true }, { cycloneFrom: [30.0, 127.5], cycloneName: 'Typhoon' }),
  z('luzon', 'Luzon', 'PHL', 15.5, 120.9, 220, { tAvg: 27, tAmp: 2, wet: [6, 7, 8, 9, 10, 11], rainWet: 12, rainDry: 1 },
    { cyclone: { m: [7, 8, 9, 10, 11, 12], w: 3 }, flood: { m: [7, 8, 9, 10, 11], w: 2 } },
    { port: true, crops: ['rice'], importer: true }, { cycloneFrom: [14.5, 130.0], cycloneName: 'Typhoon' }),
  z('mekong', 'Mekong Delta & Central Highlands', 'VNM', 11.2, 106.8, 240, { tAvg: 27, tAmp: 2, wet: [5, 6, 7, 8, 9, 10, 11], rainWet: 9, rainDry: 1 },
    { flood: { m: [9, 10, 11], w: 3 }, cyclone: { m: [9, 10, 11], w: 1.5 }, drought: { m: [2, 3, 4], w: 2 } },
    { crops: ['rice', 'coffee'], port: true }, { cycloneFrom: [12.0, 115.0], cycloneName: 'Typhoon' }),
  z('thailand', 'Central Thailand', 'THA', 14.3, 100.6, 200, { tAvg: 28.5, tAmp: 2.5, wet: [5, 6, 7, 8, 9, 10], rainWet: 8, rainDry: 0.5 },
    { flood: { m: [8, 9, 10, 11], w: 2.5 }, drought: { m: [2, 3, 4], w: 1.5 }, heatwave: { m: [4, 5], w: 1 } },
    { crops: ['rice', 'sugar'], electronics: true }),
  z('java', 'Java & Sumatra', 'IDN', -4.0, 106.0, 350, { tAvg: 27, tAmp: 1, wet: [11, 12, 1, 2, 3], rainWet: 10, rainDry: 2 },
    { flood: { m: [11, 12, 1, 2, 3], w: 3 }, drought: { m: [7, 8, 9, 10], w: 1.5 } },
    { crops: ['palmoil', 'coffee'], port: true }),
  z('malaysia', 'Peninsular Malaysia', 'MYS', 4.2, 102.0, 220, { tAvg: 27, tAmp: 1, wet: [10, 11, 12, 1], rainWet: 10, rainDry: 5 },
    { flood: { m: [11, 12, 1], w: 3, label: 'Monsoon flooding' } },
    { crops: ['palmoil'], electronics: true, port: true }),
  z('queensland', 'Queensland & New South Wales', 'AUS', -27.5, 150.5, 400, { tAvg: 21, tAmp: 6, wet: [12, 1, 2, 3], rainWet: 5, rainDry: 1.5 },
    { cyclone: { m: [12, 1, 2, 3, 4], w: 2 }, flood: { m: [12, 1, 2, 3], w: 2 }, heatwave: { m: [12, 1, 2], w: 2 }, drought: { m: [9, 10, 11], w: 1 } },
    { crops: ['wheat'], port: true }, { cycloneFrom: [-17.0, 158.0], cycloneName: 'Cyclone' }),
  z('us-gulf', 'US Gulf Coast', 'USA', 29.6, -93.5, 300, { tAvg: 21, tAmp: 8, wet: [6, 7, 8, 9], rainWet: 5, rainDry: 3 },
    { cyclone: { m: [6, 7, 8, 9, 10, 11], w: 3 }, heatwave: { m: [7, 8], w: 1 }, snow: { m: [1, 2], w: 0.4, label: 'Deep freeze' } },
    { port: true, oilgas: true }, { cycloneFrom: [24.0, -86.0], cycloneName: 'Hurricane' }),
  z('corn-belt', 'US Corn Belt', 'USA', 41.5, -92.5, 400, { tAvg: 10, tAmp: 15, wet: [5, 6, 7], rainWet: 4, rainDry: 1.5 },
    { drought: { m: [6, 7, 8], w: 2.5 }, heatwave: { m: [6, 7, 8], w: 2 }, flood: { m: [4, 5, 6], w: 1.5 }, snow: { m: [11, 12, 1, 2, 3], w: 2, label: 'Blizzard' }, storm: { m: [4, 5, 6], w: 1.5 } },
    { crops: ['corn', 'wheat'], river: true }),
  z('us-northeast', 'US Northeast', 'USA', 41.0, -74.5, 250, { tAvg: 12, tAmp: 12, wet: ALL, rainWet: 3.5, rainDry: 3.5 },
    { snow: { m: [12, 1, 2, 3], w: 2.5, label: 'Blizzard' }, heatwave: { m: [7], w: 1 }, cyclone: { m: [8, 9, 10], w: 0.8 }, storm: { m: [3, 4, 10], w: 1, label: "Nor'easter" } },
    { gasDemand: true, port: true }, { cycloneFrom: [33.0, -72.0], cycloneName: 'Hurricane' }),
  z('prairies', 'Canadian Prairies', 'CAN', 51.0, -106.0, 400, { tAvg: 3, tAmp: 18, wet: [6, 7], rainWet: 2.5, rainDry: 0.8 },
    { drought: { m: [6, 7, 8], w: 2 }, snow: { m: [9, 10, 11, 12, 1, 2, 3], w: 2, label: 'Early winter' }, heatwave: { m: [7], w: 1 } },
    { crops: ['wheat'] }),
  z('brazil-coffee', 'Minas Gerais & São Paulo', 'BRA', -21.0, -46.5, 300, { tAvg: 21, tAmp: 3.5, wet: [11, 12, 1, 2, 3], rainWet: 8, rainDry: 1 },
    { drought: { m: [7, 8, 9, 10], w: 2 }, snow: { m: [6, 7, 8], w: 1.5, label: 'Frost' }, flood: { m: [12, 1, 2], w: 1.5 }, heatwave: { m: [10, 11, 12, 1], w: 1 } },
    { crops: ['coffee', 'sugar'], port: true }),
  z('pampas', 'Argentine Pampas', 'ARG', -34.0, -61.0, 380, { tAvg: 16.5, tAmp: 7, wet: [10, 11, 12, 1, 2, 3, 4], rainWet: 3, rainDry: 1.5 },
    { drought: { m: [11, 12, 1, 2], w: 2.5 }, heatwave: { m: [12, 1, 2], w: 2 }, flood: { m: [3, 4], w: 1 } },
    { crops: ['wheat', 'corn'] }),
  z('veracruz', 'Gulf of Mexico coast (Veracruz)', 'MEX', 19.5, -96.5, 220, { tAvg: 25, tAmp: 3, wet: [6, 7, 8, 9, 10], rainWet: 8, rainDry: 1 },
    { cyclone: { m: [6, 7, 8, 9, 10, 11], w: 2 }, drought: { m: [3, 4, 5], w: 1 } },
    { port: true, oilgas: true, crops: ['sugar', 'coffee'] }, { cycloneFrom: [21.0, -90.0], cycloneName: 'Hurricane' }),
  z('west-europe', 'Northern France & Germany', 'DEU', 50.5, 7.5, 380, { tAvg: 10.5, tAmp: 9, wet: ALL, rainWet: 2.2, rainDry: 2.2 },
    { snow: { m: [11, 12, 1, 2], w: 2.5, label: 'Early winter' }, heatwave: { m: [6, 7, 8], w: 2 }, drought: { m: [6, 7, 8], w: 1 }, flood: { m: [1, 2, 6, 7], w: 1 }, storm: { m: [10, 11, 12, 1, 2, 3], w: 1.5, label: 'Windstorm' } },
    { crops: ['wheat'], gasDemand: true, river: true }),
  z('uk-northsea', 'UK & North Sea', 'GBR', 54.5, 0.5, 330, { tAvg: 10, tAmp: 6, wet: ALL, rainWet: 2.8, rainDry: 2.8 },
    { storm: { m: [10, 11, 12, 1, 2, 3], w: 2.5, label: 'Windstorm' }, snow: { m: [12, 1, 2], w: 1.5, label: 'Cold snap' }, flood: { m: [10, 11, 12, 1, 2], w: 1 } },
    { oilgas: true, gasDemand: true, port: true }),
  z('benelux', 'Rotterdam & Benelux', 'NLD', 51.9, 4.5, 140, { tAvg: 10.5, tAmp: 7, wet: ALL, rainWet: 2.3, rainDry: 2.3 },
    { storm: { m: [10, 11, 12, 1, 2, 3], w: 2, label: 'Windstorm' }, flood: { m: [11, 12, 1, 2], w: 1 }, snow: { m: [12, 1, 2], w: 1, label: 'Cold snap' } },
    { port: true, gasDemand: true }),
  z('mediterranean', 'Spain & Italy', 'ESP', 40.0, -1.0, 450, { tAvg: 16, tAmp: 9, wet: [10, 11, 12, 1, 2, 3, 4], rainWet: 2, rainDry: 0.5 },
    { heatwave: { m: [6, 7, 8], w: 3 }, drought: { m: [5, 6, 7, 8, 9], w: 2 }, flood: { m: [9, 10, 11], w: 1, label: 'Flash floods' } },
    { crops: ['wheat'] }),
  z('black-sea', 'Southern Russia (Black Sea)', 'RUS', 46.5, 40.5, 380, { tAvg: 10, tAmp: 14, wet: ALL, rainWet: 1.5, rainDry: 1.5 },
    { drought: { m: [5, 6, 7, 8], w: 2 }, heatwave: { m: [7, 8], w: 1.5 }, snow: { m: [11, 12, 1, 2], w: 2, label: 'Early winter' } },
    { crops: ['wheat', 'corn'], port: true, oilgas: true }),
  z('gulf-arabia', 'Eastern Saudi Arabia', 'SAU', 26.4, 50.1, 300, { tAvg: 27.5, tAmp: 9, wet: [12, 1, 2], rainWet: 0.6, rainDry: 0.05 },
    { heatwave: { m: [6, 7, 8, 9], w: 3 }, storm: { m: [3, 4, 5, 6], w: 1.5, label: 'Sandstorm' } },
    { oilgas: true, port: true }),
  z('hormuz', 'UAE & Strait of Hormuz', 'ARE', 25.2, 55.3, 200, { tAvg: 28, tAmp: 8, wet: [12, 1, 2], rainWet: 0.7, rainDry: 0.05 },
    { heatwave: { m: [6, 7, 8, 9], w: 2 }, storm: { m: [3, 4, 5], w: 1, label: 'Sandstorm' }, cyclone: { m: [5, 6, 10, 11], w: 0.5 } },
    { oilgas: true, port: true }, { cycloneFrom: [21.0, 61.0], cycloneName: 'Cyclone' }),
  z('nile', 'Nile Delta', 'EGY', 30.8, 31.0, 180, { tAvg: 22, tAmp: 7, wet: [12, 1], rainWet: 0.8, rainDry: 0.05 },
    { heatwave: { m: [5, 6, 7, 8], w: 2.5 }, storm: { m: [3, 4], w: 1, label: 'Sandstorm' } },
    { crops: ['cotton', 'wheat', 'rice'], importer: true }),
  z('east-africa', 'Kenyan & Ethiopian Highlands', 'KEN', 0.5, 37.5, 350, { tAvg: 19, tAmp: 1.5, wet: [3, 4, 5, 10, 11, 12], rainWet: 5, rainDry: 1 },
    { drought: { m: [1, 2, 6, 7, 8, 9], w: 2 }, flood: { m: [4, 5, 10, 11, 12], w: 2 } },
    { crops: ['coffee'] }),
  z('cocoa-belt', 'Ghana & Côte d’Ivoire cocoa belt', 'GHA', 6.7, -2.0, 280, { tAvg: 26.5, tAmp: 1.5, wet: [4, 5, 6, 7, 8, 9, 10], rainWet: 6, rainDry: 1 },
    { drought: { m: [12, 1, 2], w: 2, label: 'Harmattan drought' }, flood: { m: [6, 7, 9, 10], w: 1.5 }, heatwave: { m: [2, 3], w: 1 } },
    { crops: ['cocoa'], port: true }),
  z('niger-delta', 'Lagos & Niger Delta', 'NGA', 5.8, 5.5, 250, { tAvg: 27, tAmp: 1.5, wet: [4, 5, 6, 7, 8, 9, 10], rainWet: 8, rainDry: 1 },
    { flood: { m: [7, 8, 9, 10], w: 2.5 } },
    { oilgas: true, port: true, crops: ['cocoa'] }),
  z('maize-belt', 'South African maize belt', 'ZAF', -27.0, 27.5, 350, { tAvg: 17, tAmp: 6, wet: [11, 12, 1, 2, 3], rainWet: 3.5, rainDry: 0.5 },
    { drought: { m: [11, 12, 1, 2], w: 2 }, heatwave: { m: [12, 1, 2], w: 1.5 }, storm: { m: [11, 12, 1], w: 1.5, label: 'Hailstorm' } },
    { crops: ['corn'] }),
  z('anatolia', 'Central Anatolia', 'TUR', 39.0, 33.5, 350, { tAvg: 11, tAmp: 12, wet: [12, 1, 2, 3, 4], rainWet: 1.5, rainDry: 0.4 },
    { drought: { m: [6, 7, 8, 9], w: 2 }, snow: { m: [12, 1, 2], w: 2 }, heatwave: { m: [7, 8], w: 1 } },
    { crops: ['wheat', 'cotton'], importer: true }),
  z('sri-lanka', 'Sri Lanka', 'LKA', 7.5, 80.7, 160, { tAvg: 27, tAmp: 1.5, wet: [5, 6, 10, 11, 12], rainWet: 8, rainDry: 3 },
    { flood: { m: [5, 6, 10, 11, 12], w: 2.5, label: 'Monsoon flooding' }, cyclone: { m: [11, 12], w: 1 } },
    { crops: ['rice'], port: true, importer: true }, { cycloneFrom: [9.5, 87.0], cycloneName: 'Cyclone' }),
];
export const ZONE_BY_ID = Object.fromEntries(WEATHER_ZONES.map((zz) => [zz.id, zz]));

/** One-click scenarios for the Scenario lab (the examples from the brief). */
export const WEATHER_SCENARIOS = [
  { id: 'punjab-heat', label: 'Heatwave in Punjab', zone: 'punjab-pk', type: 'heatwave', intensity: 0.9 },
  { id: 'shanghai-typhoon', label: 'Typhoon near Shanghai', zone: 'shanghai', type: 'cyclone', intensity: 0.85 },
  { id: 'europe-winter', label: 'Early winter in Europe', zone: 'west-europe', type: 'snow', intensity: 0.8 },
  { id: 'sindh-flood', label: 'Monsoon flooding in Sindh', zone: 'sindh', type: 'flood', intensity: 0.9 },
  { id: 'karachi-cyclone', label: 'Cyclone near Karachi Port', zone: 'karachi', type: 'cyclone', intensity: 0.95 },
  { id: 'gulf-hurricane', label: 'Hurricane on the US Gulf Coast', zone: 'us-gulf', type: 'cyclone', intensity: 0.85 },
  { id: 'brazil-frost', label: 'Frost in Brazil coffee belt', zone: 'brazil-coffee', type: 'snow', intensity: 0.8 },
];
