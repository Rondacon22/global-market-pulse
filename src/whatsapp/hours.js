/**
 * Business-hours check, shared by the website and the alert server's WhatsApp bot.
 * Pure function: pass the hours object from config.js and (optionally) a date.
 */
export function isOpen(hours, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: hours.timeZone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(date);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday').value);
  const hour = Number(parts.find((p) => p.type === 'hour').value);
  return hours.days.includes(day) && hour >= hours.open && hour < hours.close;
}
