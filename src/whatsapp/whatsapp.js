/**
 * WhatsApp click-to-chat links (used by the small “Ask on WhatsApp” buttons),
 * and the reply-time note. Plain links only: no WhatsApp Business API, no tracking.
 *
 * Uses only Meta's official link format https://wa.me/<number>?text=<message>.
 * On phones (browser or installed app) wa.me opens the WhatsApp app; on desktop
 * it offers WhatsApp Web or the desktop app; if WhatsApp isn't installed, the
 * wa.me page explains how to get it. No unofficial libraries.
 */
import { WHATSAPP, whatsappEnabled } from './config';
import { isOpen } from './hours';

export { whatsappEnabled };

/** https://wa.me/<number>?text=<url-encoded message> */
export function waLink(message = WHATSAPP.defaultMessage) {
  return `https://wa.me/${WHATSAPP.number}?text=${encodeURIComponent(message)}`;
}

/** "Usually replies within 12 hours" outside business hours, otherwise null. */
export function replyNote(date = new Date()) {
  return isOpen(WHATSAPP.hours, date) ? null : `We usually reply within ${WHATSAPP.replyWithinHours} hours`;
}

export const hoursLabel = WHATSAPP.hours.label;
