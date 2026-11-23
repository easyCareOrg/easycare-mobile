/**
 * Civil-time helpers for Europe/Madrid without extra dependencies.
 * Used so dose slots match the backend calculator even when the device is in GMT.
 *
 * Gap/overlap rules mirror Java `LocalDateTime.atZone(ZoneId.of("Europe/Madrid"))`:
 * - Gap (spring): shift forward keeping minutes (02:30 → 03:30).
 * - Overlap (autumn): choose the earlier offset.
 */

export const CARE_TIME_ZONE = 'Europe/Madrid';

type WallParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const formatterByZone = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterByZone.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterByZone.set(timeZone, formatter);
  }
  return formatter;
}

function readWallParts(date: Date, timeZone: string): WallParts {
  const parts = formatterFor(timeZone).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((part) => part.type === type)?.value;
    return value ? Number(value) : NaN;
  };
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };
}

function wallMatches(
  wall: WallParts,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): boolean {
  return (
    wall.year === year &&
    wall.month === month &&
    wall.day === day &&
    wall.hour === hour &&
    wall.minute === minute
  );
}

/** Zone offset at `instant`: wall-as-UTC minus the instant. */
function offsetAt(instant: number, timeZone: string): number {
  const wall = readWallParts(new Date(instant), timeZone);
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return wallAsUtc - instant;
}

/**
 * Epoch ms for a civil wall clock in `timeZone` (default Europe/Madrid).
 * Overlaps prefer the earlier instant; gaps advance like Java LocalDateTime.atZone.
 */
export function zonedWallTimeToEpoch(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string = CARE_TIME_ZONE,
): number {
  const nominal = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const dayMs = 24 * 60 * 60 * 1000;
  const offsets = new Set([
    offsetAt(nominal - dayMs, timeZone),
    offsetAt(nominal + dayMs, timeZone),
  ]);

  const candidates: number[] = [];
  const matches: number[] = [];
  for (const offset of offsets) {
    const candidate = nominal - offset;
    candidates.push(candidate);
    const wall = readWallParts(new Date(candidate), timeZone);
    if (wallMatches(wall, year, month, day, hour, minute)) {
      matches.push(candidate);
    }
  }

  if (matches.length > 0) {
    return Math.min(...matches);
  }
  // Gap: previous offset yields the later instant (02:30 → 03:30, same minute).
  return Math.max(...candidates);
}

/** "yyyy-MM-dd" of `epochMs` in Europe/Madrid. */
export function madridIsoDateFromEpoch(epochMs: number): string {
  const wall = readWallParts(new Date(epochMs), CARE_TIME_ZONE);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;
}

/** "HH:mm" of `epochMs` in Europe/Madrid. */
export function formatMadridTime(epochMs: number): string {
  const wall = readWallParts(new Date(epochMs), CARE_TIME_ZONE);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(wall.hour)}:${pad(wall.minute)}`;
}

/** Inclusive start / exclusive end epoch for a Madrid civil day. */
export function madridDayRange(isoDate: string): [number, number] {
  const [year, month, day] = isoDate.split('-').map(Number);
  const start = zonedWallTimeToEpoch(year, month, day, 0, 0);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = zonedWallTimeToEpoch(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    0,
    0,
  );
  return [start, end];
}
