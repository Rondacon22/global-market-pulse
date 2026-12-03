/**
 * Phone numbers for the contact form's WhatsApp option. Shared by the website and the
 * server so both accept exactly the same numbers.
 */

/** Country codes offered in the selector. Pakistan first (the default). */
export const COUNTRY_CODES = [
  { cc: '92', name: 'Pakistan', flag: '🇵🇰', example: '300 1234567' },
  { cc: '971', name: 'United Arab Emirates', flag: '🇦🇪', example: '50 123 4567' },
  { cc: '966', name: 'Saudi Arabia', flag: '🇸🇦', example: '50 123 4567' },
  { cc: '974', name: 'Qatar', flag: '🇶🇦', example: '3312 3456' },
  { cc: '968', name: 'Oman', flag: '🇴🇲', example: '9212 3456' },
  { cc: '965', name: 'Kuwait', flag: '🇰🇼', example: '500 12345' },
  { cc: '973', name: 'Bahrain', flag: '🇧🇭', example: '3600 1234' },
  { cc: '44', name: 'United Kingdom', flag: '🇬🇧', example: '7700 900123' },
  { cc: '1', name: 'United States / Canada', flag: '🇺🇸', example: '415 555 0132' },
  { cc: '91', name: 'India', flag: '🇮🇳', example: '98765 43210' },
  { cc: '880', name: 'Bangladesh', flag: '🇧🇩', example: '1812 345678' },
  { cc: '86', name: 'China', flag: '🇨🇳', example: '131 2345 6789' },
  { cc: '90', name: 'Türkiye', flag: '🇹🇷', example: '501 234 5678' },
  { cc: '49', name: 'Germany', flag: '🇩🇪', example: '1512 3456789' },
  { cc: '33', name: 'France', flag: '🇫🇷', example: '6 12 34 56 78' },
  { cc: '61', name: 'Australia', flag: '🇦🇺', example: '412 345 678' },
  { cc: '60', name: 'Malaysia', flag: '🇲🇾', example: '12 345 6789' },
  { cc: '65', name: 'Singapore', flag: '🇸🇬', example: '8123 4567' },
  { cc: '27', name: 'South Africa', flag: '🇿🇦', example: '71 123 4567' },
  { cc: '234', name: 'Nigeria', flag: '🇳🇬', example: '802 123 4567' },
];

/**
 * WhatsApp number check: country code + national number, digits only.
 * Returns the full international number (digits, no +) or null.
 */
export function normalizePhone(cc, number) {
  const code = String(cc ?? '').replace(/\D/g, '');
  let n = String(number ?? '').replace(/[\s\-().]/g, '');
  if (!/^\d{1,3}$/.test(code)) return null;
  if (n.startsWith('+')) {
    // Someone typed the country code into the number box too.
    if (!n.slice(1).startsWith(code)) return null;
    n = n.slice(1 + code.length);
  } else if (n.startsWith('00' + code)) n = n.slice(2 + code.length);
  if (!/^\d+$/.test(n)) return null;
  n = n.replace(/^0+/, ''); // local trunk prefix, e.g. 0300 → 300
  if (code === '92' && !/^3\d{9}$/.test(n)) return null; // Pakistan mobiles: 3XX XXXXXXX
  const full = code + n;
  if (n.length < 6 || full.length < 8 || full.length > 15) return null;
  return full;
}


/** "+92 300 1234567" style display for a stored number (digits only). */
export function formatPhone(full) {
  if (!full) return '';
  const c = COUNTRY_CODES.map((x) => x.cc).sort((a, b) => b.length - a.length).find((x) => full.startsWith(x));
  if (!c) return `+${full}`;
  const n = full.slice(c.length);
  return `+${c} ${n.length > 7 ? `${n.slice(0, n.length - 7)} ${n.slice(-7)}` : n}`;
}
