/**
 * Routine recurrence rules: pure functions with no WatermelonDB or React dependency,
 * so they can be checked with `node scripts/check-recurrence.mjs`.
 *
 * Keep this file self-contained (no local imports): Node runs it with type stripping.
 * Dates are local calendar days as "yyyy-MM-dd" strings, which compare correctly as text.
 */

/** Same values (and case) as `RoutineRecurrence` in easycare-backend. */
export type RoutineRecurrence = 'DAILY' | 'CUSTOM' | 'WEEKLY' | 'MONTHLY';

/** Same values (and case) as `TaskStatus` in easycare-backend. */
export type TaskStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED';

export const RECURRENCES: readonly RoutineRecurrence[] = ['CUSTOM', 'DAILY', 'WEEKLY', 'MONTHLY'];

/** ISO 8601 weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const ISO_WEEKDAYS: readonly IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

export type RecurrenceRule = {
  recurrence: RoutineRecurrence;
  /** CUSTOM: exact dates, sorted and unique. */
  specificDates: string[];
  /** WEEKLY: ISO weekdays, sorted and unique. */
  weekDays: IsoWeekday[];
  /** MONTHLY: day of month (1-31); null when `isEndOfMonth`. */
  monthDay: number | null;
  /** MONTHLY: last day of every month. */
  isEndOfMonth: boolean;
  /** DAILY / WEEKLY / MONTHLY: first day the routine applies. */
  startDate: string | null;
  /** DAILY / WEEKLY / MONTHLY: last day the routine applies; null = no end. */
  endDate: string | null;
};

/** Values as stored in the `routines` table (see `ruleToColumns` / `ruleFromColumns`). */
export type RecurrenceColumns = {
  recurrence: string;
  specificDates: string | null;
  weekDays: string | null;
  monthDay: number | null;
  isEndOfMonth: boolean | null;
  startDate: string | null;
  endDate: string | null;
};

// --- Dates -----------------------------------------------------------------

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parts(date: string): { year: number; month: number; day: number } {
  const match = ISO_DATE.exec(date);
  if (!match) {
    throw new Error(`Invalid date "${date}", expected yyyy-MM-dd`);
  }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Local calendar day of `date` as "yyyy-MM-dd". */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const { year, month, day } = parts(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function addDays(date: string, days: number): string {
  const { year, month, day } = parts(date);
  return toIsoDate(new Date(year, month - 1, day + days));
}

/** `month` is 1-12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function isoWeekday(date: string): IsoWeekday {
  const { year, month, day } = parts(date);
  const jsDay = new Date(year, month - 1, day).getDay(); // 0 = Sunday
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

// --- Rules -----------------------------------------------------------------

/** Whether a routine with `rule` has a task on `date` ("yyyy-MM-dd"). */
export function occursOn(rule: RecurrenceRule, date: string): boolean {
  if (rule.recurrence === 'CUSTOM') {
    return rule.specificDates.includes(date);
  }

  if (rule.startDate && date < rule.startDate) {
    return false;
  }
  if (rule.endDate && date > rule.endDate) {
    return false;
  }

  switch (rule.recurrence) {
    case 'DAILY':
      return true;
    case 'WEEKLY':
      return rule.weekDays.includes(isoWeekday(date));
    case 'MONTHLY': {
      const { year, month, day } = parts(date);
      if (rule.isEndOfMonth) {
        return day === daysInMonth(year, month);
      }
      // Months without that day (e.g. 31 in April) are skipped.
      return rule.monthDay === day;
    }
    default:
      return false;
  }
}

/** Day-of-month values that make the form ask about "end of month". */
export function needsEndOfMonthQuestion(day: number): boolean {
  return day >= 29 && day <= 31;
}

function uniqueSorted<T extends string | number>(values: T[]): T[] {
  return [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Clears every field that does not apply to the rule's recurrence. */
export function normalizeRule(rule: RecurrenceRule): RecurrenceRule {
  const empty: RecurrenceRule = {
    recurrence: rule.recurrence,
    specificDates: [],
    weekDays: [],
    monthDay: null,
    isEndOfMonth: false,
    startDate: null,
    endDate: null,
  };

  if (rule.recurrence === 'CUSTOM') {
    return { ...empty, specificDates: uniqueSorted(rule.specificDates) };
  }

  const period = { startDate: rule.startDate, endDate: rule.endDate };
  switch (rule.recurrence) {
    case 'DAILY':
      return { ...empty, ...period };
    case 'WEEKLY':
      return { ...empty, ...period, weekDays: uniqueSorted(rule.weekDays) };
    case 'MONTHLY':
      return rule.isEndOfMonth
        ? { ...empty, ...period, isEndOfMonth: true }
        : { ...empty, ...period, monthDay: rule.monthDay };
    default:
      return empty;
  }
}

/** Why a rule is rejected; the UI maps each code to a translated message. */
export type RecurrenceRuleError =
  | 'datesRequired'
  | 'invalidDate'
  | 'startDateInvalid'
  | 'endDateInvalid'
  | 'endBeforeStart'
  | 'weekDaysRequired'
  | 'monthDayRequired'
  | 'datesInPast'
  | 'startDateInPast';

/** Error code for an incomplete or inconsistent rule, or null when it is valid. */
export function validateRule(rule: RecurrenceRule): RecurrenceRuleError | null {
  if (rule.recurrence === 'CUSTOM') {
    if (rule.specificDates.length === 0) {
      return 'datesRequired';
    }
    return rule.specificDates.every(isIsoDate) ? null : 'invalidDate';
  }

  if (!rule.startDate || !isIsoDate(rule.startDate)) {
    return 'startDateInvalid';
  }
  if (rule.endDate !== null) {
    if (!isIsoDate(rule.endDate)) {
      return 'endDateInvalid';
    }
    if (rule.endDate < rule.startDate) {
      return 'endBeforeStart';
    }
  }

  if (rule.recurrence === 'WEEKLY' && rule.weekDays.length === 0) {
    return 'weekDaysRequired';
  }
  if (rule.recurrence === 'MONTHLY' && !rule.isEndOfMonth) {
    const day = rule.monthDay;
    if (day === null || !Number.isInteger(day) || day < 1 || day > 31) {
      return 'monthDayRequired';
    }
  }
  return null;
}

/**
 * Last day the routine applies: the end date, or the latest date of a CUSTOM
 * routine. null when it has no end.
 */
export function lastDay(rule: RecurrenceRule): string | null {
  if (rule.recurrence === 'CUSTOM') {
    const sorted = [...rule.specificDates].sort();
    return sorted.length > 0 ? sorted[sorted.length - 1] : null;
  }
  return rule.endDate;
}

/**
 * Whether the routine is over: its last day has fully passed. On the last day
 * itself the routine still applies (and gets its task).
 */
export function isExpired(rule: RecurrenceRule, today: string): boolean {
  const last = lastDay(rule);
  return last !== null && last < today;
}

/**
 * Error code when `rule` has a date before `today` that is new or changed
 * compared with `original` (the routine as saved; null when creating). Past
 * dates that were already saved are allowed, so editing an existing routine
 * never forces changing them. The end date is not checked here.
 */
export function validateNotPast(
  rule: RecurrenceRule,
  original: RecurrenceRule | null,
  today: string,
): RecurrenceRuleError | null {
  if (rule.recurrence === 'CUSTOM') {
    const saved = original?.recurrence === 'CUSTOM' ? original.specificDates : [];
    const newPast = rule.specificDates.some((date) => date < today && !saved.includes(date));
    return newPast ? 'datesInPast' : null;
  }

  const savedStart = original && original.recurrence !== 'CUSTOM' ? original.startDate : null;
  if (rule.startDate !== null && rule.startDate < today && rule.startDate !== savedStart) {
    return 'startDateInPast';
  }
  return null;
}

// --- Storage ---------------------------------------------------------------

function encodeList(values: (string | number)[]): string | null {
  return values.length > 0 ? values.join(',') : null;
}

function decodeList(value: string | null): string[] {
  return value
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function isRecurrence(value: string): value is RoutineRecurrence {
  return (RECURRENCES as readonly string[]).includes(value);
}

/** Column values for a rule; fields that do not apply are stored as null. */
export function ruleToColumns(rule: RecurrenceRule): RecurrenceColumns {
  const normalized = normalizeRule(rule);
  return {
    recurrence: normalized.recurrence,
    specificDates: encodeList(normalized.specificDates),
    weekDays: encodeList(normalized.weekDays),
    monthDay: normalized.monthDay,
    isEndOfMonth: normalized.recurrence === 'MONTHLY' ? normalized.isEndOfMonth : null,
    startDate: normalized.startDate,
    endDate: normalized.endDate,
  };
}

/**
 * Rule for stored columns. `createdDate` ("yyyy-MM-dd") fills data that older
 * routines lack: start date, the weekday of a WEEKLY routine without days, and
 * the single date of a CUSTOM routine without dates.
 */
export function ruleFromColumns(columns: RecurrenceColumns, createdDate: string): RecurrenceRule {
  const recurrence = isRecurrence(columns.recurrence) ? columns.recurrence : 'DAILY';

  const specificDates = decodeList(columns.specificDates).filter(isIsoDate);
  const weekDays = decodeList(columns.weekDays)
    .map(Number)
    .filter((day): day is IsoWeekday => (ISO_WEEKDAYS as readonly number[]).includes(day));

  return normalizeRule({
    recurrence,
    specificDates:
      recurrence === 'CUSTOM' && specificDates.length === 0 ? [createdDate] : specificDates,
    weekDays:
      recurrence === 'WEEKLY' && weekDays.length === 0 ? [isoWeekday(createdDate)] : weekDays,
    monthDay: columns.monthDay,
    isEndOfMonth: columns.isEndOfMonth === true,
    startDate: columns.startDate ?? createdDate,
    endDate: columns.endDate,
  });
}

/** Default rule for a new routine starting on `today`. */
export function defaultRule(today: string): RecurrenceRule {
  return normalizeRule({
    recurrence: 'DAILY',
    specificDates: [],
    weekDays: [],
    monthDay: null,
    isEndOfMonth: false,
    startDate: today,
    endDate: null,
  });
}
