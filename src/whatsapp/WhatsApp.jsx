/**
 * Reusable WhatsApp UI:
 *  - <ChatOnWhatsApp />   inline "Chat on WhatsApp" button (contact page)
 *  - <WhatsAppIconLink /> small icon link (country panel, route planner)
 * They render nothing until a number is configured (src/whatsapp/config.js).
 */
import { waLink, replyNote, hoursLabel, whatsappEnabled } from './whatsapp';

export const WA_GREEN = '#25D366';

/** WhatsApp glyph (as used in Meta's click-to-chat brand assets). */
export function WhatsAppIcon({ size = 24, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.39 9.39 0 0 1-1.44-5.01c0-5.2 4.23-9.43 9.44-9.43a9.37 9.37 0 0 1 6.67 2.77 9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.23 9.43-9.44 9.43zm8.03-17.46A11.27 11.27 0 0 0 12.05.72C5.8.72.71 5.8.71 12.05c0 2 .52 3.95 1.52 5.67L.62 23.6l6.02-1.58a11.33 11.33 0 0 0 5.41 1.38h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02z" />
    </svg>
  );
}

/** Inline button: "Chat on WhatsApp". Variants: 'solid' (green) or 'outline'. */
export function ChatOnWhatsApp({ message, label = 'Chat on WhatsApp', variant = 'solid', showNote = true, className = '' }) {
  if (!whatsappEnabled()) return null;
  const note = showNote ? replyNote() : null;
  const solid = variant === 'solid';
  return (
    <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <a
        href={waLink(message)}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128C7E] ${solid ? 'text-[#073B1F] hover:brightness-95' : 'border border-[#25D366] text-current hover:bg-[#25D366]/10'}`}
        style={solid ? { background: WA_GREEN } : undefined}
      >
        <WhatsAppIcon size={20} className={solid ? '' : 'text-[#25D366]'} /> {label}
        <span className="sr-only"> (opens WhatsApp)</span>
      </a>
      {note && <span className="text-xs opacity-80">{note} · {hoursLabel}</span>}
    </span>
  );
}

/** Small square icon link for dashboard toolbars (matches .icon-btn). */
export function WhatsAppIconLink({ message, label }) {
  if (!whatsappEnabled()) return null;
  return (
    <a href={waLink(message)} target="_blank" rel="noopener noreferrer" className="icon-btn hover:border-[#25D366]/70" title={label} aria-label={`${label} (opens WhatsApp)`}>
      <WhatsAppIcon size={15} className="text-[#25D366]" />
    </a>
  );
}
