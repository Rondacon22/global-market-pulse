/**
 * WhatsApp click-to-chat settings. Change them here (or with build variables).
 *
 *  - number: international format, digits only (no +, spaces or leading zeros),
 *    e.g. 923001234567. While it is empty, every WhatsApp button stays hidden.
 *    VITE_WHATSAPP_NUMBER (a GitHub Actions variable) overrides it.
 *  - hours: when replies are fast. Outside them the button shows replyNote.
 *  - hiddenOn: paths where the floating button is not shown.
 */
const env = import.meta.env || {};

/** Your WhatsApp business number, digits only, e.g. '923001234567'. */
const NUMBER = '923320145765';

export const WHATSAPP = {
  number: String(env.VITE_WHATSAPP_NUMBER || NUMBER).replace(/\D/g, ''),
  businessName: 'Global Market Pulse',
  defaultMessage: 'Hi Global Market Pulse, I have a question.',
  hours: {
    timeZone: 'Asia/Karachi',
    days: [1, 2, 3, 4, 5], // Monday–Friday (0 = Sunday)
    open: 9, // 09:00
    close: 18, // 18:00
    label: 'Mon–Fri, 9:00–18:00 Pakistan time',
  },
  replyWithinHours: 12,
  hiddenOn: ['/inbox'],
};

export const whatsappEnabled = () => WHATSAPP.number.length >= 8;
