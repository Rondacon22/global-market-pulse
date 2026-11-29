/**
 * Logistics network: places (cities, ports, borders, airports), sea waypoints and
 * chokepoints, and the road / rail / sea links between them. Air links are generated
 * between airports. Coordinates are approximate; links follow real corridors
 * (motorways, rail lines, shipping lanes) at the level of detail a map overview needs.
 *
 * Flags: port, air, rail, border, choke (chokepoint), wp (sea waypoint — not selectable)
 */

const P = (id, name, iso2, iso3, region, lat, lng, flags = '') => ({
  id, name, iso2, iso3, region, lat, lng,
  port: flags.includes('p'), air: flags.includes('a'), rail: flags.includes('r'),
  border: flags.includes('b'), choke: flags.includes('c'), wp: flags.includes('w'),
});

export const NODES = [
  // Pakistan
  P('khi', 'Karachi', 'PK', 'PAK', 'Pakistan', 24.85, 67.0, 'par'),
  P('gwd', 'Gwadar', 'PK', 'PAK', 'Pakistan', 25.12, 62.33, 'p'),
  P('lhe', 'Lahore', 'PK', 'PAK', 'Pakistan', 31.55, 74.34, 'ar'),
  P('isb', 'Islamabad', 'PK', 'PAK', 'Pakistan', 33.68, 73.05, 'ar'),
  P('gjr', 'Gujranwala', 'PK', 'PAK', 'Pakistan', 32.16, 74.19, ''),
  P('fsd', 'Faisalabad', 'PK', 'PAK', 'Pakistan', 31.42, 73.08, 'r'),
  P('mux', 'Multan', 'PK', 'PAK', 'Pakistan', 30.2, 71.47, 'r'),
  P('skz', 'Sukkur', 'PK', 'PAK', 'Pakistan', 27.7, 68.86, 'r'),
  P('pew', 'Peshawar', 'PK', 'PAK', 'Pakistan', 34.01, 71.58, 'ar'),
  P('uet', 'Quetta', 'PK', 'PAK', 'Pakistan', 30.18, 66.98, ''),
  P('torkham', 'Torkham border', 'PK', 'PAK', 'Pakistan', 34.12, 71.09, 'b'),
  P('wagah', 'Wagah–Attari border', 'PK', 'PAK', 'Pakistan', 31.6, 74.57, 'b'),
  // South Asia
  P('del', 'Delhi', 'IN', 'IND', 'South Asia', 28.61, 77.21, 'ar'),
  P('bom', 'Mumbai (Nhava Sheva)', 'IN', 'IND', 'South Asia', 18.95, 72.95, 'par'),
  P('blr', 'Bengaluru', 'IN', 'IND', 'South Asia', 12.97, 77.59, 'ar'),
  P('maa', 'Chennai', 'IN', 'IND', 'South Asia', 13.08, 80.27, 'pr'),
  P('ccu', 'Kolkata', 'IN', 'IND', 'South Asia', 22.57, 88.36, 'par'),
  P('cgp', 'Chittagong', 'BD', 'BGD', 'South Asia', 22.33, 91.8, 'p'),
  P('cmb', 'Colombo', 'LK', 'LKA', 'South Asia', 6.95, 79.85, 'pa'),
  // Middle East
  P('dxb', 'Dubai (Jebel Ali)', 'AE', 'ARE', 'Middle East', 25.01, 55.06, 'pa'),
  P('fjr', 'Fujairah', 'AE', 'ARE', 'Middle East', 25.12, 56.36, 'p'),
  P('auh', 'Abu Dhabi', 'AE', 'ARE', 'Middle East', 24.45, 54.38, 'p'),
  P('doh', 'Doha', 'QA', 'QAT', 'Middle East', 25.29, 51.53, 'pa'),
  P('ruh', 'Riyadh', 'SA', 'SAU', 'Middle East', 24.71, 46.68, 'ar'),
  P('dmm', 'Dammam', 'SA', 'SAU', 'Middle East', 26.43, 50.1, 'pr'),
  P('jed', 'Jeddah', 'SA', 'SAU', 'Middle East', 21.49, 39.19, 'pa'),
  P('mct', 'Muscat (Sohar)', 'OM', 'OMN', 'Middle East', 24.36, 56.74, 'pa'),
  P('sll', 'Salalah', 'OM', 'OMN', 'Middle East', 16.95, 54.0, 'p'),
  P('ist', 'Istanbul', 'TR', 'TUR', 'Europe', 41.01, 28.98, 'par'),
  P('psd', 'Port Said', 'EG', 'EGY', 'Africa', 31.26, 32.3, 'p'),
  P('cai', 'Cairo', 'EG', 'EGY', 'Africa', 30.04, 31.24, 'a'),
  // Europe
  P('pir', 'Piraeus', 'GR', 'GRC', 'Europe', 37.94, 23.64, 'p'),
  P('gen', 'Genoa', 'IT', 'ITA', 'Europe', 44.4, 8.93, 'p'),
  P('mil', 'Milan', 'IT', 'ITA', 'Europe', 45.46, 9.19, 'ar'),
  P('vlc', 'Valencia', 'ES', 'ESP', 'Europe', 39.45, -0.32, 'p'),
  P('alg', 'Algeciras', 'ES', 'ESP', 'Europe', 36.13, -5.45, 'p'),
  P('mad', 'Madrid', 'ES', 'ESP', 'Europe', 40.42, -3.7, 'ar'),
  P('par', 'Paris', 'FR', 'FRA', 'Europe', 48.86, 2.35, 'ar'),
  P('lon', 'London', 'GB', 'GBR', 'Europe', 51.47, -0.45, 'a'),
  P('flx', 'Felixstowe', 'GB', 'GBR', 'Europe', 51.95, 1.32, 'p'),
  P('rtm', 'Rotterdam', 'NL', 'NLD', 'Europe', 51.95, 4.14, 'pr'),
  P('ams', 'Amsterdam', 'NL', 'NLD', 'Europe', 52.31, 4.76, 'a'),
  P('anr', 'Antwerp', 'BE', 'BEL', 'Europe', 51.26, 4.4, 'pr'),
  P('ham', 'Hamburg', 'DE', 'DEU', 'Europe', 53.54, 9.97, 'pr'),
  P('fra', 'Frankfurt', 'DE', 'DEU', 'Europe', 50.11, 8.68, 'ar'),
  P('waw', 'Warsaw', 'PL', 'POL', 'Europe', 52.23, 21.01, 'ar'),
  P('brest', 'Brest–Małaszewicze border', 'PL', 'POL', 'Europe', 52.08, 23.69, 'rb'),
  P('mow', 'Moscow', 'RU', 'RUS', 'Europe', 55.76, 37.62, 'ar'),
  P('nvs', 'Novorossiysk', 'RU', 'RUS', 'Europe', 44.72, 37.77, 'p'),
  // East Asia
  P('sha', 'Shanghai', 'CN', 'CHN', 'East Asia', 31.23, 121.47, 'par'),
  P('pek', 'Beijing', 'CN', 'CHN', 'East Asia', 39.9, 116.4, 'ar'),
  P('xian', 'Xi’an', 'CN', 'CHN', 'East Asia', 34.34, 108.94, 'r'),
  P('khg', 'Khorgos border', 'KZ', 'CHN', 'East Asia', 44.2, 80.4, 'rb'),
  P('ala', 'Almaty', 'KZ', 'KAZ', 'East Asia', 43.24, 76.9, 'r'),
  P('can', 'Guangzhou', 'CN', 'CHN', 'East Asia', 23.13, 113.26, 'ar'),
  P('szx', 'Shenzhen (Yantian)', 'CN', 'CHN', 'East Asia', 22.57, 114.27, 'p'),
  P('hkg', 'Hong Kong', 'HK', 'CHN', 'East Asia', 22.31, 114.17, 'pa'),
  P('tyo', 'Tokyo–Yokohama', 'JP', 'JPN', 'East Asia', 35.44, 139.64, 'pa'),
  P('pus', 'Busan', 'KR', 'KOR', 'East Asia', 35.1, 129.04, 'pr'),
  P('sel', 'Seoul', 'KR', 'KOR', 'East Asia', 37.57, 126.98, 'ar'),
  // Southeast Asia & Oceania
  P('sin', 'Singapore', 'SG', 'SGP', 'Southeast Asia', 1.26, 103.84, 'pa'),
  P('pkg', 'Port Klang (Kuala Lumpur)', 'MY', 'MYS', 'Southeast Asia', 3.0, 101.39, 'par'),
  P('bkk', 'Bangkok (Laem Chabang)', 'TH', 'THA', 'Southeast Asia', 13.08, 100.88, 'par'),
  P('sgn', 'Ho Chi Minh City', 'VN', 'VNM', 'Southeast Asia', 10.77, 106.7, 'pa'),
  P('mnl', 'Manila', 'PH', 'PHL', 'Southeast Asia', 14.6, 120.97, 'pa'),
  P('jkt', 'Jakarta (Tanjung Priok)', 'ID', 'IDN', 'Southeast Asia', -6.1, 106.88, 'pa'),
  P('syd', 'Sydney', 'AU', 'AUS', 'Oceania', -33.95, 151.2, 'pa'),
  // Africa
  P('los', 'Lagos', 'NG', 'NGA', 'Africa', 6.45, 3.39, 'pa'),
  P('mba', 'Mombasa', 'KE', 'KEN', 'Africa', -4.05, 39.67, 'pr'),
  P('nbo', 'Nairobi', 'KE', 'KEN', 'Africa', -1.29, 36.82, 'ar'),
  P('dur', 'Durban', 'ZA', 'ZAF', 'Africa', -29.87, 31.03, 'pr'),
  P('jnb', 'Johannesburg', 'ZA', 'ZAF', 'Africa', -26.2, 28.05, 'ar'),
  // Americas
  P('nyc', 'New York–New Jersey', 'US', 'USA', 'North America', 40.67, -74.05, 'par'),
  P('chi', 'Chicago', 'US', 'USA', 'North America', 41.88, -87.63, 'ar'),
  P('atl', 'Atlanta', 'US', 'USA', 'North America', 33.75, -84.39, 'ar'),
  P('hou', 'Houston', 'US', 'USA', 'North America', 29.73, -95.27, 'par'),
  P('lax', 'Los Angeles–Long Beach', 'US', 'USA', 'North America', 33.75, -118.22, 'par'),
  P('yyz', 'Toronto', 'CA', 'CAN', 'North America', 43.65, -79.38, 'ar'),
  P('laredo', 'Laredo border', 'US', 'USA', 'North America', 27.5, -99.5, 'b'),
  P('mex', 'Mexico City', 'MX', 'MEX', 'Latin America', 19.43, -99.13, 'a'),
  P('sao', 'São Paulo', 'BR', 'BRA', 'Latin America', -23.55, -46.63, 'a'),
  P('ssz', 'Santos', 'BR', 'BRA', 'Latin America', -23.96, -46.3, 'p'),
  P('bue', 'Buenos Aires', 'AR', 'ARG', 'Latin America', -34.6, -58.38, 'pa'),
  // Chokepoints (selectable as checkpoints, not as origin/destination)
  P('c-hormuz', 'Strait of Hormuz', '', '', 'Sea', 26.4, 56.6, 'cw'),
  P('c-babelm', 'Bab el-Mandeb', '', '', 'Sea', 12.6, 43.3, 'cw'),
  P('c-suez', 'Suez Canal', 'EG', 'EGY', 'Sea', 30.6, 32.35, 'cw'),
  P('c-malacca', 'Strait of Malacca', '', '', 'Sea', 2.6, 101.0, 'cw'),
  P('c-gibraltar', 'Strait of Gibraltar', '', '', 'Sea', 35.95, -5.6, 'cw'),
  P('c-panama', 'Panama Canal', 'PA', 'PAN', 'Sea', 9.08, -79.68, 'cw'),
  P('c-bosphorus', 'Bosphorus', 'TR', 'TUR', 'Sea', 41.12, 29.07, 'cw'),
  P('c-dover', 'Dover Strait', '', '', 'Sea', 51.0, 1.5, 'cw'),
  P('c-cape', 'Cape of Good Hope', 'ZA', 'ZAF', 'Sea', -35.0, 18.5, 'cw'),
  P('c-taiwan', 'Taiwan Strait', '', '', 'Sea', 24.3, 119.6, 'cw'),
  // Sea waypoints
  P('w-arabian', 'Arabian Sea', '', '', 'Sea', 17.0, 62.5, 'w'),
  P('w-gulfoman', 'Gulf of Oman', '', '', 'Sea', 24.6, 58.6, 'w'),
  P('w-aden', 'Gulf of Aden', '', '', 'Sea', 12.8, 48.5, 'w'),
  P('w-redsea', 'Red Sea', '', '', 'Sea', 20.5, 38.4, 'w'),
  P('w-indian', 'Indian Ocean', '', '', 'Sea', 5.2, 80.8, 'w'),
  P('w-bengal', 'Bay of Bengal', '', '', 'Sea', 13.0, 87.0, 'w'),
  P('w-andaman', 'Andaman Sea', '', '', 'Sea', 7.0, 96.5, 'w'),
  P('w-scs', 'South China Sea', '', '', 'Sea', 12.0, 112.5, 'w'),
  P('w-ecs', 'East China Sea', '', '', 'Sea', 29.0, 124.5, 'w'),
  P('w-npac-w', 'North Pacific (west)', '', '', 'Sea', 36.0, 158.0, 'w'),
  P('w-npac-e', 'North Pacific (east)', '', '', 'Sea', 36.0, -150.0, 'w'),
  P('w-pac-mex', 'Pacific off Mexico', '', '', 'Sea', 15.0, -101.0, 'w'),
  P('w-caribbean', 'Caribbean Sea', '', '', 'Sea', 15.5, -76.0, 'w'),
  P('w-gulfmex', 'Gulf of Mexico', '', '', 'Sea', 25.0, -89.0, 'w'),
  P('w-florida', 'Off Florida', '', '', 'Sea', 27.0, -78.5, 'w'),
  P('w-natl', 'North Atlantic', '', '', 'Sea', 44.0, -40.0, 'w'),
  P('w-med-e', 'Eastern Mediterranean', '', '', 'Sea', 33.8, 26.0, 'w'),
  P('w-med-c', 'Central Mediterranean', '', '', 'Sea', 37.0, 12.5, 'w'),
  P('w-med-w', 'Western Mediterranean', '', '', 'Sea', 37.6, 2.0, 'w'),
  P('w-portugal', 'Off Portugal', '', '', 'Sea', 39.0, -11.0, 'w'),
  P('w-biscay', 'Bay of Biscay', '', '', 'Sea', 46.5, -7.5, 'w'),
  P('w-canary', 'Off the Canary Islands', '', '', 'Sea', 27.5, -17.0, 'w'),
  P('w-wafrica', 'Gulf of Guinea', '', '', 'Sea', 2.0, 3.0, 'w'),
  P('w-sa-atl', 'South Atlantic', '', '', 'Sea', -16.0, 4.0, 'w'),
  P('w-brazil', 'Off Brazil', '', '', 'Sea', -12.0, -32.0, 'w'),
  P('w-madagascar', 'Mozambique Channel', '', '', 'Sea', -20.0, 41.0, 'w'),
  P('w-somalia', 'Off Somalia', '', '', 'Sea', 2.0, 52.0, 'w'),
  P('w-java', 'Java Sea', '', '', 'Sea', -5.5, 112.0, 'w'),
  P('w-arafura', 'Arafura Sea', '', '', 'Sea', -9.5, 131.0, 'w'),
  P('w-torres', 'Torres Strait', '', '', 'Sea', -10.3, 142.5, 'w'),
  P('w-coral', 'Coral Sea', '', '', 'Sea', -19.0, 155.0, 'w'),
  P('w-sio', 'South Indian Ocean', '', '', 'Sea', -14.0, 76.0, 'w'),
  P('w-eq-atl', 'Equatorial Atlantic', '', '', 'Sea', 2.0, -17.0, 'w'),
];
export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));
export const PLACES = NODES.filter((n) => !n.wp);

/** Road links: [a, b, name, roadFactor?] */
export const ROAD = [
  ['khi', 'skz', 'M-9 / N-5 highway'], ['skz', 'mux', 'M-5 motorway'], ['mux', 'lhe', 'M-3 / M-4'], ['mux', 'fsd', 'M-4 motorway'],
  ['fsd', 'lhe', 'M-3 / M-11'], ['fsd', 'isb', 'M-4 / M-2'], ['lhe', 'isb', 'M-2 motorway'], ['lhe', 'gjr', 'N-5 GT Road'], ['gjr', 'isb', 'N-5 GT Road'],
  ['isb', 'pew', 'M-1 motorway'], ['pew', 'torkham', 'N-5 Khyber Pass'], ['lhe', 'wagah', 'Wagah road'], ['wagah', 'del', 'NH-44'],
  ['khi', 'gwd', 'N-10 Makran Coastal Highway'], ['khi', 'uet', 'N-25 highway'], ['uet', 'skz', 'N-65 highway'],
  ['del', 'bom', 'Delhi–Mumbai Expressway'], ['bom', 'blr', 'NH-48'], ['blr', 'maa', 'NH-48'], ['del', 'ccu', 'NH-19'],
  ['dxb', 'auh', 'E11'], ['dxb', 'fjr', 'E84 / E611'], ['fjr', 'mct', 'Oman coastal road'], ['dxb', 'mct', 'Hatta border road'],
  ['auh', 'ruh', 'Ghuwaifat–Riyadh road', 1.2], ['ruh', 'dmm', 'Riyadh–Dammam highway'], ['ruh', 'jed', 'Highway 40'], ['dmm', 'doh', 'Salwa border road'], ['mct', 'sll', 'Oman Route 31'],
  ['ist', 'fra', 'Balkan corridor', 1.2], ['fra', 'rtm', 'A3 / A12'], ['rtm', 'anr', 'A16 / E19'], ['anr', 'par', 'E19 / A1'], ['fra', 'ham', 'A7'],
  ['ham', 'waw', 'A2 / E30'], ['waw', 'brest', 'E30'], ['brest', 'mow', 'M1 Minsk–Moscow'], ['fra', 'mil', 'Gotthard corridor'], ['mil', 'gen', 'A7'],
  ['par', 'mad', 'A10 / AP-1'], ['mad', 'vlc', 'A-3'], ['mad', 'alg', 'A-4 / A-7'], ['fra', 'par', 'A4'], ['fra', 'waw', 'A4 / A2'], ['lon', 'par', 'Channel Tunnel'],
  ['lon', 'flx', 'A14'], ['ams', 'rtm', 'A4'], ['cai', 'psd', 'Cairo–Port Said road'],
  ['sha', 'pek', 'G2 Beijing–Shanghai'], ['sha', 'can', 'G15 / G4'], ['can', 'szx', 'G15'], ['szx', 'hkg', 'Shenzhen Bay crossing'], ['sha', 'xian', 'G40'],
  ['xian', 'pek', 'G5'], ['xian', 'khg', 'G30 Lianhuo', 1.15], ['khg', 'ala', 'A-353 / M-39'], ['sel', 'pus', 'Gyeongbu Expressway'],
  ['sin', 'pkg', 'North–South Expressway'], ['pkg', 'bkk', 'AH2 via Sadao border'], ['bkk', 'sgn', 'AH1 via Cambodia'],
  ['dur', 'jnb', 'N3'], ['mba', 'nbo', 'A109'],
  ['nyc', 'chi', 'I-80 / I-90'], ['nyc', 'atl', 'I-85 / I-95'], ['atl', 'hou', 'I-10 / I-20'], ['chi', 'hou', 'I-55 / I-45'], ['hou', 'lax', 'I-10'],
  ['chi', 'lax', 'I-40 / I-15'], ['yyz', 'chi', 'Hwy 401 / I-94'], ['yyz', 'nyc', 'QEW / I-90'], ['hou', 'laredo', 'I-35'], ['laredo', 'mex', 'Mexico Hwy 57'],
  ['ssz', 'sao', 'Anchieta–Imigrantes'], ['sao', 'bue', 'BR-116 / Ruta 14'], ['ala', 'mow', 'M-36 / M-5', 1.15],
];

/** Rail links: [a, b, name] */
export const RAIL = [
  ['khi', 'skz', 'ML-1'], ['skz', 'mux', 'ML-1'], ['mux', 'lhe', 'ML-1'], ['lhe', 'isb', 'ML-1'], ['isb', 'pew', 'ML-1'], ['fsd', 'lhe', 'Shorkot–Lahore line'], ['mux', 'fsd', 'Shorkot line'],
  ['del', 'bom', 'Western DFC'], ['del', 'ccu', 'Eastern DFC'], ['bom', 'blr', 'Mumbai–Bengaluru line'], ['blr', 'maa', 'Chennai line'],
  ['ruh', 'dmm', 'Saudi east line'],
  ['sha', 'xian', 'Longhai line'], ['xian', 'khg', 'Lanxin line'], ['khg', 'ala', 'Altynkol line'], ['ala', 'mow', 'Trans-Kazakh route'], ['mow', 'brest', 'Moscow–Brest line'],
  ['brest', 'waw', 'E20'], ['waw', 'ham', 'Berlin corridor'], ['ham', 'rtm', 'Betuwe link'], ['rtm', 'anr', 'Rotterdam–Antwerp'], ['rtm', 'fra', 'Rhine corridor'],
  ['fra', 'mil', 'Gotthard base tunnel'], ['fra', 'par', 'LGV Est'], ['par', 'mad', 'Atlantic corridor'], ['sha', 'pek', 'Jinghu line'], ['sha', 'can', 'Hukun / Jingguang'], ['pek', 'xian', 'Jingguang / Longhai'],
  ['sel', 'pus', 'Gyeongbu line'], ['pkg', 'bkk', 'KTM / SRT line'], ['sin', 'pkg', 'KTM line'],
  ['nyc', 'chi', 'Northeast corridor'], ['chi', 'lax', 'Southern Transcon'], ['chi', 'hou', 'Union Pacific'], ['hou', 'lax', 'Sunset Route'], ['chi', 'yyz', 'CN line'], ['chi', 'atl', 'CSX line'],
  ['dur', 'jnb', 'Natal corridor'], ['mba', 'nbo', 'Standard Gauge Railway'],
];

/** Sea links: [a, b] — lanes between ports, chokepoints and waypoints. */
export const SEA = [
  ['khi', 'w-arabian'], ['khi', 'w-gulfoman'], ['gwd', 'w-gulfoman'], ['gwd', 'w-arabian'], ['mct', 'w-gulfoman'], ['fjr', 'w-gulfoman'],
  ['w-gulfoman', 'c-hormuz'], ['c-hormuz', 'dxb'], ['c-hormuz', 'auh'], ['c-hormuz', 'doh'], ['c-hormuz', 'dmm'], ['dxb', 'auh'], ['doh', 'dmm'],
  ['w-gulfoman', 'w-arabian'], ['sll', 'w-arabian'], ['sll', 'w-aden'], ['w-arabian', 'bom'], ['w-arabian', 'w-aden'], ['w-arabian', 'w-indian'], ['w-arabian', 'w-somalia'],
  ['bom', 'cmb'], ['cmb', 'w-indian'], ['maa', 'w-bengal'], ['ccu', 'w-bengal'], ['cgp', 'w-bengal'], ['w-bengal', 'w-indian'], ['w-bengal', 'w-andaman'],
  ['w-indian', 'w-andaman'], ['w-andaman', 'c-malacca'], ['c-malacca', 'pkg'], ['c-malacca', 'sin'], ['sin', 'w-scs'], ['sin', 'jkt'], ['sin', 'w-java'],
  ['w-scs', 'sgn'], ['w-scs', 'bkk'], ['w-scs', 'mnl'], ['w-scs', 'hkg'], ['w-scs', 'szx'], ['w-scs', 'c-taiwan'], ['hkg', 'szx'], ['c-taiwan', 'w-ecs'],
  ['w-ecs', 'sha'], ['w-ecs', 'pus'], ['pus', 'tyo'], ['tyo', 'w-npac-w'], ['w-ecs', 'w-npac-w'], ['w-npac-w', 'w-npac-e'], ['w-npac-e', 'lax'],
  ['lax', 'w-pac-mex'], ['w-pac-mex', 'c-panama'], ['c-panama', 'w-caribbean'], ['w-caribbean', 'w-gulfmex'], ['w-gulfmex', 'hou'], ['w-caribbean', 'w-florida'],
  ['w-gulfmex', 'w-florida'], ['w-florida', 'nyc'], ['nyc', 'w-natl'], ['w-natl', 'c-dover'], ['w-natl', 'w-portugal'], ['w-florida', 'w-natl'],
  ['w-aden', 'c-babelm'], ['c-babelm', 'w-redsea'], ['w-redsea', 'jed'], ['w-redsea', 'c-suez'], ['c-suez', 'psd'], ['psd', 'w-med-e'],
  ['w-med-e', 'pir'], ['pir', 'c-bosphorus'], ['c-bosphorus', 'ist'], ['ist', 'nvs'], ['w-med-e', 'w-med-c'], ['w-med-c', 'gen'], ['w-med-c', 'w-med-w'],
  ['w-med-w', 'vlc'], ['w-med-w', 'c-gibraltar'], ['c-gibraltar', 'alg'], ['c-gibraltar', 'w-portugal'], ['c-gibraltar', 'w-canary'],
  ['w-portugal', 'w-biscay'], ['w-biscay', 'c-dover'], ['c-dover', 'flx'], ['c-dover', 'rtm'], ['c-dover', 'anr'], ['rtm', 'ham'], ['rtm', 'anr'],
  ['w-canary', 'w-wafrica'], ['w-wafrica', 'los'], ['w-wafrica', 'w-sa-atl'], ['w-sa-atl', 'c-cape'], ['c-cape', 'dur'], ['dur', 'w-madagascar'],
  ['w-madagascar', 'mba'], ['w-madagascar', 'w-somalia'], ['w-somalia', 'mba'], ['w-somalia', 'w-aden'], ['w-madagascar', 'w-indian'],
  ['ssz', 'w-brazil'], ['w-brazil', 'w-canary'], ['w-brazil', 'w-caribbean'], ['bue', 'ssz'], ['w-brazil', 'w-sa-atl'],
  ['w-andaman', 'w-sio'], ['w-indian', 'w-sio'], ['w-sio', 'w-madagascar'], ['w-sio', 'c-cape'], ['jkt', 'w-sio'],
  ['w-sa-atl', 'w-eq-atl'], ['w-eq-atl', 'w-canary'], ['w-canary', 'w-portugal'], ['w-eq-atl', 'w-wafrica'], ['w-eq-atl', 'w-brazil'],
  ['syd', 'w-coral'], ['w-coral', 'w-torres'], ['w-torres', 'w-arafura'], ['w-arafura', 'w-java'], ['w-java', 'jkt'],
];

/** Canal transit hours and fees per FEU. */
/** Hours include typical queueing: Panama often means 2–3 days' wait for large ships. */
export const CANALS = { 'c-suez': { hours: 18, fee: 160 }, 'c-panama': { hours: 66, fee: 260 } };

/** Regions where conflicts can disrupt shipping and overflights. */
export const CONFLICT_REGIONS = [
  { id: 'redsea', name: 'Red Sea & Bab el-Mandeb', lat: 15.5, lng: 41.5, radiusKm: 700, w: 3 },
  { id: 'hormuz', name: 'Strait of Hormuz', lat: 26.3, lng: 56.4, radiusKm: 180, w: 2 },
  { id: 'blacksea', name: 'Black Sea', lat: 43.6, lng: 34.0, radiusKm: 480, w: 2 },
  { id: 'scs', name: 'South China Sea', lat: 12.0, lng: 114.0, radiusKm: 450, w: 0.7 },
];

export const MODES = [
  { id: 'road', label: 'Road', icon: '🚚' },
  { id: 'sea', label: 'Sea', icon: '🚢' },
  { id: 'air', label: 'Air', icon: '✈️' },
  { id: 'rail', label: 'Rail', icon: '🚆' },
];
/** Air cargo hubs (short transfers). */
export const AIR_HUBS = new Set(['dxb', 'doh', 'ist', 'fra', 'ams', 'lon', 'par', 'sin', 'hkg', 'pek', 'sha', 'tyo', 'sel', 'del', 'bom', 'jnb', 'nbo', 'cai', 'nyc', 'chi', 'atl', 'lax', 'mex', 'sao']);
/** Most telling chokepoints first, for 'via …' labels. */
export const CHOKE_PRIORITY = ['c-hormuz', 'c-babelm', 'c-suez', 'c-cape', 'c-panama', 'c-bosphorus', 'c-malacca', 'c-gibraltar', 'c-dover', 'c-taiwan'];
export const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));

/** Frequent trade lanes tracked for the "Disrupted trade routes" KPI. */
export const KEY_LANES = [
  { id: 'kl1', from: 'sha', to: 'rtm', mode: 'sea' },
  { id: 'kl2', from: 'khi', to: 'dxb', mode: 'sea' },
  { id: 'kl3', from: 'sha', to: 'lax', mode: 'sea' },
  { id: 'kl4', from: 'bom', to: 'rtm', mode: 'sea' },
  { id: 'kl5', from: 'sin', to: 'nyc', mode: 'sea' },
  { id: 'kl6', from: 'lhe', to: 'isb', mode: 'road' },
  { id: 'kl7', from: 'khi', to: 'lhe', mode: 'rail' },
  { id: 'kl8', from: 'sha', to: 'ham', mode: 'rail' },
  { id: 'kl9', from: 'dxb', to: 'fra', mode: 'air' },
  { id: 'kl10', from: 'hou', to: 'rtm', mode: 'sea' },
];

export const DEFAULT_SAVED_ROUTES = [
  { id: 'sr-khi-dxb', from: 'khi', to: 'dxb', mode: 'sea' },
  { id: 'sr-lhe-isb', from: 'lhe', to: 'isb', mode: 'road' },
  { id: 'sr-sha-rtm', from: 'sha', to: 'rtm', mode: 'sea' },
];

export const DISRUPTION_TYPES = {
  storm: { label: 'Storm', icon: '🌀' },
  flood: { label: 'Flooding', icon: '🌊' },
  heat: { label: 'Extreme heat', icon: '🔥' },
  snow: { label: 'Snow & ice', icon: '❄️' },
  congestion: { label: 'Port congestion', icon: '⚓' },
  closure: { label: 'Road closure', icon: '🚧' },
  conflict: { label: 'Conflict zone', icon: '⚠️' },
  strike: { label: 'Strike', icon: '✊' },
  border: { label: 'Border delays', icon: '🛂' },
};

/** Scenario lab presets. */
export const ROUTE_SCENARIOS = [
  { id: 'hormuz', label: 'Disruption at the Strait of Hormuz', type: 'conflict', region: 'hormuz', severity: 0.6, duration: 6 },
  { id: 'redsea', label: 'Red Sea conflict (Bab el-Mandeb)', type: 'conflict', region: 'redsea', severity: 0.85, duration: 20 },
  { id: 'khi-strike', label: 'Strike at Karachi port', type: 'strike', node: 'khi', modes: ['sea'], severity: 0.8, duration: 4 },
  { id: 'm2-closure', label: 'M-2 motorway closed (Lahore–Islamabad)', type: 'closure', edge: ['lhe', 'isb'], severity: 0.9, duration: 2 },
  { id: 'torkham', label: 'Torkham border delays', type: 'border', node: 'torkham', severity: 0.8, duration: 5 },
  { id: 'jebel-ali', label: 'Congestion at Jebel Ali (Dubai)', type: 'congestion', node: 'dxb', severity: 0.85, duration: 6 },
];
