/**
 * WhatsApp click-to-chat service: link building, context-aware messages,
 * opening WhatsApp, and an anonymous click count.
 *
 * Uses only Meta's official link format https://wa.me/<number>?text=<message>.
 * On phones (browser or installed app) wa.me opens the WhatsApp app; on desktop
 * it offers WhatsApp Web or the desktop app; if WhatsApp isn't installed, the
 * wa.me page explains how to get it. No unofficial libraries.
 */
import { useSyncExternalStore } from 'react';
import { WHATSAPP, whatsappEnabled } from './config';
import { isOpen } from './hours';
import { DATA_CONFIG } from '../services/config';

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

/* ---------- Context: what the visitor is looking at ---------- */
// Screens call setWhatsAppContext("Hi, I have a question about Pakistan…") and
// every WhatsApp button pre-fills that message. Cleared when the screen goes away.
let context = null;
const listeners = new Set();
export function setWhatsAppContext(message) {
  if (message === context) return;
  context = message;
  listeners.forEach((fn) => fn());
}
export function useWhatsAppContext() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => context);
}

/** Default message for a page path when no screen has set a more specific one. */
export function messageForPath(path) {
  const named = {
    '/features': 'Hi, I’d like to know more about Global Market Pulse’s features.',
    '/use-cases': 'Hi, I’d like to talk about using Global Market Pulse for my team.',
    '/insights': 'Hi, I have a question about today’s market brief.',
    '/about': 'Hi, I have a question about how Global Market Pulse’s data works.',
    '/contact': 'Hi Global Market Pulse, I’d like to get in touch.',
  };
  return named[path] || WHATSAPP.defaultMessage;
}

/* ---------- Opening WhatsApp ---------- */

/** Anonymous click count: which button, nothing about the person. */
function countClick(source) {
  if (!DATA_CONFIG.alertServer) return;
  const body = JSON.stringify({ source: String(source).slice(0, 40) });
  try {
    const url = `${DATA_CONFIG.alertServer}/api/wa-click`;
    if (navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
    fetch(url, { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
  } catch { /* counting must never block the chat */ }
}

/**
 * Open a chat. Links render as real <a href="https://wa.me/…"> (so they work
 * without JavaScript and with middle-click); this runs on click to count it.
 */
export function onWhatsAppClick(source) {
  countClick(source);
}
