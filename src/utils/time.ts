/** "08:00:00" | "08:00" → "08:00". */
export function formatTime(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : '--:--';
}

/** ISO date-time ("2026-10-20T08:15:00") → "08:15". */
export function formatTimeFromDateTime(dateTime: string | null | undefined): string {
  return dateTime ? dateTime.slice(11, 16) : '';
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
