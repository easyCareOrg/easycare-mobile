export type TimeEntryStatus = 'OPEN' | 'CLOSED' | 'CORRECTED';

export const OVERDUE_OPEN_MS = 12 * 60 * 60 * 1000;
export const MAX_CORRECTION_REASON_LENGTH = 500;

export type TimeEntryView = {
  id: string;
  elderlyId: string;
  caregiverId: string;
  clockInAt: number;
  clockOutAt: number | null;
  status: TimeEntryStatus;
  correctionReason: string | null;
  correctedAt: number | null;
  isPendingSync: boolean;
};

export type CorrectionValidationError =
  | 'NOT_OPEN'
  | 'NOT_OVERDUE'
  | 'INVALID_CLOCK_OUT'
  | 'CLOCK_OUT_BEFORE_IN'
  | 'CLOCK_OUT_FUTURE'
  | 'REASON_REQUIRED'
  | 'REASON_TOO_LONG';

export type DayTimeEntryGroup = {
  date: string;
  entries: TimeEntryView[];
  totalMs: number;
  hasOpen: boolean;
};

export type CaregiverPeriodTotals = {
  weekStartDate: string;
  weekEndDate: string;
  weekTotalMs: number;
  hasOpenInWeek: boolean;
  monthStartDate: string;
  monthEndDate: string;
  monthTotalMs: number;
  hasOpenInMonth: boolean;
};

export type CareHoursFilter = {
  caregiverId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
};

export type FilteredCareHoursResult = {
  rows: TimeEntryView[];
  totalMs: number;
  openCount: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function dateToLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toLocalIsoDate(epochMs: number): string {
  return dateToLocalIsoDate(new Date(epochMs));
}

export function crossesLocalMidnight(clockInAt: number, clockOutAt: number): boolean {
  return toLocalIsoDate(clockInAt) !== toLocalIsoDate(clockOutAt);
}

export function computeDurationMs(
  clockInAt: number,
  clockOutAt: number | null,
  nowMs: number = Date.now(),
): number {
  const end = clockOutAt ?? nowMs;
  if (!Number.isFinite(clockInAt) || !Number.isFinite(end)) {
    return 0;
  }
  return Math.max(0, end - clockInAt);
}

export function formatElapsedTimer(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function splitDuration(ms: number): {
  hours: number;
  minutes: number;
  totalMinutes: number;
} {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return { hours, minutes, totalMinutes };
}

export function formatDurationCompact(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0 min';
  }
  const { hours, minutes, totalMinutes } = splitDuration(ms);
  if (totalMinutes === 0) {
    return '< 1 min';
  }
  if (hours === 0) {
    return `${minutes} min`;
  }
  if (minutes === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${minutes} min`;
}

export function isOverdueOpenEntry(
  entry: Pick<TimeEntryView, 'status' | 'clockInAt'>,
  nowMs: number = Date.now(),
): boolean {
  return entry.status === 'OPEN' && nowMs - entry.clockInAt > OVERDUE_OPEN_MS;
}

export function validateCorrectionInput(
  entry: Pick<TimeEntryView, 'clockInAt' | 'status'>,
  clockOutAt: number,
  reason: string,
  nowMs: number = Date.now(),
): CorrectionValidationError | null {
  if (entry.status !== 'OPEN') {
    return 'NOT_OPEN';
  }
  if (nowMs - entry.clockInAt <= OVERDUE_OPEN_MS) {
    return 'NOT_OVERDUE';
  }
  if (!Number.isFinite(clockOutAt)) {
    return 'INVALID_CLOCK_OUT';
  }
  if (clockOutAt <= entry.clockInAt) {
    return 'CLOCK_OUT_BEFORE_IN';
  }
  if (clockOutAt > nowMs) {
    return 'CLOCK_OUT_FUTURE';
  }
  const trimmed = reason.trim();
  if (trimmed.length === 0) {
    return 'REASON_REQUIRED';
  }
  if (trimmed.length > MAX_CORRECTION_REASON_LENGTH) {
    return 'REASON_TOO_LONG';
  }
  return null;
}

export function getIsoWeekRangeLocal(referenceDate: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const base = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const isoDay = base.getDay() === 0 ? 7 : base.getDay();
  const monday = new Date(base);
  monday.setDate(base.getDate() - (isoDay - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    startDate: dateToLocalIsoDate(monday),
    endDate: dateToLocalIsoDate(sunday),
  };
}

export function getMonthRangeLocal(referenceDate: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const first = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
  const last = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0);
  return {
    startDate: dateToLocalIsoDate(first),
    endDate: dateToLocalIsoDate(last),
  };
}

export function groupTimeEntriesByDay(entries: readonly TimeEntryView[]): DayTimeEntryGroup[] {
  const sorted = [...entries].sort((a, b) => b.clockInAt - a.clockInAt);
  const groups = new Map<string, TimeEntryView[]>();

  for (const entry of sorted) {
    const day = toLocalIsoDate(entry.clockInAt);
    const list = groups.get(day);
    if (list) {
      list.push(entry);
    } else {
      groups.set(day, [entry]);
    }
  }

  return Array.from(groups.entries())
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))
    .map(([date, dayEntries]) => {
      let totalMs = 0;
      let hasOpen = false;
      for (const entry of dayEntries) {
        if (entry.status === 'OPEN') {
          hasOpen = true;
        } else {
          totalMs += computeDurationMs(entry.clockInAt, entry.clockOutAt);
        }
      }
      return { date, entries: dayEntries, totalMs, hasOpen };
    });
}

export function summarizeCaregiverPeriodTotals(
  entries: readonly TimeEntryView[],
  referenceDate: Date = new Date(),
): CaregiverPeriodTotals {
  const week = getIsoWeekRangeLocal(referenceDate);
  const month = getMonthRangeLocal(referenceDate);

  let weekTotalMs = 0;
  let monthTotalMs = 0;
  let hasOpenInWeek = false;
  let hasOpenInMonth = false;

  for (const entry of entries) {
    const day = toLocalIsoDate(entry.clockInAt);
    const inWeek = day >= week.startDate && day <= week.endDate;
    const inMonth = day >= month.startDate && day <= month.endDate;

    if (!inWeek && !inMonth) {
      continue;
    }

    if (entry.status === 'OPEN') {
      if (inWeek) hasOpenInWeek = true;
      if (inMonth) hasOpenInMonth = true;
      continue;
    }

    const duration = computeDurationMs(entry.clockInAt, entry.clockOutAt);
    if (inWeek) weekTotalMs += duration;
    if (inMonth) monthTotalMs += duration;
  }

  return {
    weekStartDate: week.startDate,
    weekEndDate: week.endDate,
    weekTotalMs,
    hasOpenInWeek,
    monthStartDate: month.startDate,
    monthEndDate: month.endDate,
    monthTotalMs,
    hasOpenInMonth,
  };
}

export function filterCareHours(
  entries: readonly TimeEntryView[],
  filter: CareHoursFilter,
): FilteredCareHoursResult {
  const caregiverId =
    filter.caregiverId && filter.caregiverId !== 'ALL' ? filter.caregiverId : null;
  const fromDate = filter.fromDate?.trim() || null;
  const toDate = filter.toDate?.trim() || null;

  const rows = entries
    .filter((entry) => {
      if (caregiverId && entry.caregiverId !== caregiverId) {
        return false;
      }
      const day = toLocalIsoDate(entry.clockInAt);
      if (fromDate && day < fromDate) {
        return false;
      }
      if (toDate && day > toDate) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.clockInAt - a.clockInAt);

  let totalMs = 0;
  let openCount = 0;
  for (const row of rows) {
    if (row.status === 'OPEN') {
      openCount += 1;
    } else {
      totalMs += computeDurationMs(row.clockInAt, row.clockOutAt);
    }
  }

  return { rows, totalMs, openCount };
}
