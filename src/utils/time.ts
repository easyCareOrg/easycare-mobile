/** "08:00:00" | "08:00" → "08:00". */
export function formatTime(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : '--:--';
}

/** "08:30" → today's Date at 08:30 (for native time pickers). */
export function timeToDate(time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date;
}

/** Date → "HH:mm". */
export function dateToTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** "2026-10-24" → local Date at midnight (for native date pickers). */
export function isoDateToDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

/** "2026-10-24" → "24/10/2026". */
export function formatIsoDate(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}
