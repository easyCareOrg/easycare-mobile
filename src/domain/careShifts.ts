/**
 * Care shift calendar rules: pure functions with no WatermelonDB or React dependency.
 * Civil dates/times stay local (yyyy-MM-dd / HH:mm); never convert calendar fields to UTC.
 */

import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { t } from '@/i18n/core';

export type CareShiftAssignmentType = 'ONCE' | 'WEEKLY';

/** ISO 8601 weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const ISO_WEEKDAYS: readonly IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

export const WEEKDAY_KEYS = {
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
  7: 'sun',
} as const satisfies Record<IsoWeekday, string>;

/** Live weekday labels (`short` "Lun", `initial` "L", `long` "Lunes") in the active language. */
export function weekdayLabels(
  form: 'short' | 'initial' | 'long',
): Readonly<Record<IsoWeekday, string>> {
  const labels = {} as Record<IsoWeekday, string>;
  for (const day of ISO_WEEKDAYS) {
    Object.defineProperty(labels, day, {
      enumerable: true,
      get: () => t(`shifts:weekdays.${form}.${WEEKDAY_KEYS[day]}`),
    });
  }
  return labels;
}

export const WEEKDAY_LABELS = weekdayLabels('short');

export const NOTES_MAX_LENGTH = 2000;

export type CareShiftRule = {
  assignmentType: CareShiftAssignmentType;
  startDate: string;
  endDate: string | null;
  weekDays: IsoWeekday[] | null;
  startTime: string;
  endTime: string;
};

export type CareShiftColumns = {
  assignmentType: string;
  startDate: string;
  endDate: string | null;
  weekDays: string | null;
  startTime: string;
  endTime: string;
};

export type CareShiftRecordLike = CareShiftRule & {
  id: string;
  caregiverId: string;
};

/** One concrete interval produced for a calendar day range (not an infinite series dump). */
export type ShiftOccurrence = {
  shiftId: string;
  caregiverId: string;
  /** Calendar day the shift starts on. */
  startDate: string;
  /** Calendar day the shift ends on (next day when overnight). */
  endDate: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  /** Inclusive minutes from local epoch day 0 for sorting/overlap. */
  startMinute: number;
  /** Exclusive end minute from local epoch day 0. */
  endMinute: number;
};

export type DayInterval = {
  shiftId: string;
  caregiverId: string;
  /** Minutes from midnight of the viewed day; overnight from previous day starts at 0. */
  startMinute: number;
  /** Exclusive end minute on the viewed day (max 1440). */
  endMinute: number;
  /** Absolute start (for labels that cross midnight). */
  absoluteStartDate: string;
  absoluteStartTime: string;
  absoluteEndDate: string;
  absoluteEndTime: string;
  isOvernight: boolean;
  continuesFromPreviousDay: boolean;
  continuesToNextDay: boolean;
};

export type ShiftWarning =
  | {
      kind: 'overlap';
      otherShiftId: string;
      date: string;
      draftLabel: string;
      otherLabel: string;
      message: string;
    }
  | {
      kind: 'gap';
      date: string;
      fromLabel: string;
      toLabel: string;
      message: string;
    };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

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

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const { year, month, day } = parts(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const { year, month, day } = parts(date);
  return toIsoDate(new Date(year, month - 1, day + days));
}

export function compareIsoDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isoWeekday(date: string): IsoWeekday {
  const { year, month, day } = parts(date);
  const jsDay = new Date(year, month - 1, day).getDay();
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

export function isValidTime(value: string): boolean {
  return TIME.test(value);
}

export function parseTimeMinutes(value: string): number {
  const match = TIME.exec(value);
  if (!match) {
    throw new Error(`Invalid time "${value}", expected HH:mm`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTimeMinutes(total: number): string {
  const normalized = ((total % 1440) + 1440) % 1440;
  return `${pad(Math.floor(normalized / 60))}:${pad(normalized % 60)}`;
}

export function isOvernight(startTime: string, endTime: string): boolean {
  return parseTimeMinutes(endTime) < parseTimeMinutes(startTime);
}

/** Local civil epoch day index (stable across DST for date arithmetic). */
export function dateToDayIndex(date: string): number {
  const { year, month, day } = parts(date);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function dayIndexToDate(index: number): string {
  const date = new Date(index * 86_400_000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function parseWeekDaysCsv(raw: string | null | undefined): IsoWeekday[] {
  if (!raw || !raw.trim()) {
    return [];
  }
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((token) => Number(token.trim()))
        .filter(
          (value): value is IsoWeekday => Number.isInteger(value) && value >= 1 && value <= 7,
        ),
    ),
  ).sort((a, b) => a - b);
}

export function serializeWeekDays(days: readonly IsoWeekday[] | null | undefined): string | null {
  if (!days || days.length === 0) {
    return null;
  }
  return [...new Set(days)]
    .filter((day): day is IsoWeekday => day >= 1 && day <= 7)
    .sort((a, b) => a - b)
    .join(',');
}

export function ruleFromColumns(columns: CareShiftColumns): CareShiftRule {
  const assignmentType: CareShiftAssignmentType =
    columns.assignmentType === 'WEEKLY' ? 'WEEKLY' : 'ONCE';
  return {
    assignmentType,
    startDate: columns.startDate,
    endDate: assignmentType === 'ONCE' ? null : columns.endDate,
    weekDays: assignmentType === 'ONCE' ? null : parseWeekDaysCsv(columns.weekDays),
    startTime: columns.startTime,
    endTime: columns.endTime,
  };
}

export function ruleToColumns(rule: CareShiftRule): CareShiftColumns {
  const normalized = normalizeRule(rule);
  return {
    assignmentType: normalized.assignmentType,
    startDate: normalized.startDate,
    endDate: normalized.endDate,
    weekDays: serializeWeekDays(normalized.weekDays),
    startTime: normalized.startTime,
    endTime: normalized.endTime,
  };
}

export function normalizeRule(rule: CareShiftRule): CareShiftRule {
  if (rule.assignmentType === 'ONCE') {
    return {
      assignmentType: 'ONCE',
      startDate: rule.startDate,
      endDate: null,
      weekDays: null,
      startTime: rule.startTime,
      endTime: rule.endTime,
    };
  }
  return {
    assignmentType: 'WEEKLY',
    startDate: rule.startDate,
    endDate: rule.endDate,
    weekDays: [...new Set(rule.weekDays ?? [])].sort((a, b) => a - b) as IsoWeekday[],
    startTime: rule.startTime,
    endTime: rule.endTime,
  };
}

/** Field errors that must block save. Returns null when valid. */
export function validateRule(rule: CareShiftRule): string | null {
  if (!isIsoDate(rule.startDate)) {
    return t('shifts:validation.invalidStartDate');
  }
  if (!isValidTime(rule.startTime) || !isValidTime(rule.endTime)) {
    return t('shifts:validation.invalidTimeFormat');
  }
  if (rule.startTime === rule.endTime) {
    return t('shifts:validation.sameStartEnd');
  }
  if (rule.assignmentType === 'ONCE') {
    if (rule.endDate != null) {
      return t('shifts:validation.onceWithEndDate');
    }
    if (rule.weekDays != null && rule.weekDays.length > 0) {
      return t('shifts:validation.onceWithWeekDays');
    }
    return null;
  }
  if (rule.assignmentType !== 'WEEKLY') {
    return t('shifts:validation.invalidAssignmentType');
  }
  const days = rule.weekDays ?? [];
  if (days.length === 0) {
    return t('shifts:validation.weekDaysRequired');
  }
  if (days.some((day) => day < 1 || day > 7)) {
    return t('shifts:validation.invalidWeekDays');
  }
  if (rule.endDate != null) {
    if (!isIsoDate(rule.endDate)) {
      return t('shifts:validation.invalidEndDate');
    }
    if (compareIsoDates(rule.endDate, rule.startDate) < 0) {
      return t('shifts:validation.endBeforeStart');
    }
  }
  return null;
}

export function validateNotes(notes: string | null | undefined): string | null {
  if (notes == null) {
    return null;
  }
  if (notes.length > NOTES_MAX_LENGTH) {
    return t('shifts:validation.notesTooLong', { max: NOTES_MAX_LENGTH });
  }
  return null;
}

export function occursOn(rule: CareShiftRule, date: string): boolean {
  const normalized = normalizeRule(rule);
  if (compareIsoDates(date, normalized.startDate) < 0) {
    return false;
  }
  if (normalized.endDate && compareIsoDates(date, normalized.endDate) > 0) {
    return false;
  }
  if (normalized.assignmentType === 'ONCE') {
    return date === normalized.startDate;
  }
  const days = normalized.weekDays ?? [];
  return days.includes(isoWeekday(date));
}

function absoluteInterval(
  rule: CareShiftRule,
  startDate: string,
): {
  startMinute: number;
  endMinute: number;
  endDate: string;
  isOvernight: boolean;
} {
  const startMin = parseTimeMinutes(rule.startTime);
  const endMin = parseTimeMinutes(rule.endTime);
  const overnight = endMin < startMin;
  const startDay = dateToDayIndex(startDate);
  const startMinute = startDay * 1440 + startMin;
  const endMinute = overnight ? (startDay + 1) * 1440 + endMin : startDay * 1440 + endMin;
  return {
    startMinute,
    endMinute,
    endDate: overnight ? addDays(startDate, 1) : startDate,
    isOvernight: overnight,
  };
}

/** Expand shift records into occurrences whose start day falls in [rangeStart, rangeEnd]. */
export function expandShiftsInRange(
  shifts: readonly CareShiftRecordLike[],
  rangeStart: string,
  rangeEnd: string,
): ShiftOccurrence[] {
  if (compareIsoDates(rangeEnd, rangeStart) < 0) {
    return [];
  }
  const out: ShiftOccurrence[] = [];
  for (const shift of shifts) {
    const rule = normalizeRule(shift);
    const from = compareIsoDates(rule.startDate, rangeStart) > 0 ? rule.startDate : rangeStart;
    const to =
      rule.endDate && compareIsoDates(rule.endDate, rangeEnd) < 0 ? rule.endDate : rangeEnd;
    if (compareIsoDates(to, from) < 0) {
      continue;
    }
    for (let date = from; compareIsoDates(date, to) <= 0; date = addDays(date, 1)) {
      if (!occursOn(rule, date)) {
        continue;
      }
      const interval = absoluteInterval(rule, date);
      out.push({
        shiftId: shift.id,
        caregiverId: shift.caregiverId,
        startDate: date,
        endDate: interval.endDate,
        startTime: rule.startTime,
        endTime: rule.endTime,
        isOvernight: interval.isOvernight,
        startMinute: interval.startMinute,
        endMinute: interval.endMinute,
      });
    }
  }
  return out.sort((a, b) =>
    a.startMinute !== b.startMinute
      ? a.startMinute - b.startMinute
      : a.shiftId.localeCompare(b.shiftId),
  );
}

/**
 * Intervals that cover any part of `date` (including overnight leftover from the previous day).
 * End is exclusive within the day window [0, 1440).
 */
export function intervalsCoveringDay(
  shifts: readonly CareShiftRecordLike[],
  date: string,
): DayInterval[] {
  const prev = addDays(date, -1);
  const dayStart = dateToDayIndex(date) * 1440;
  const dayEnd = dayStart + 1440;
  const occurrences = expandShiftsInRange(shifts, prev, date);
  const intervals: DayInterval[] = [];
  for (const occurrence of occurrences) {
    const clippedStart = Math.max(occurrence.startMinute, dayStart);
    const clippedEnd = Math.min(occurrence.endMinute, dayEnd);
    if (clippedStart >= clippedEnd) {
      continue;
    }
    intervals.push({
      shiftId: occurrence.shiftId,
      caregiverId: occurrence.caregiverId,
      startMinute: clippedStart - dayStart,
      endMinute: clippedEnd - dayStart,
      absoluteStartDate: occurrence.startDate,
      absoluteStartTime: occurrence.startTime,
      absoluteEndDate: occurrence.endDate,
      absoluteEndTime: occurrence.endTime,
      isOvernight: occurrence.isOvernight,
      continuesFromPreviousDay: occurrence.startMinute < dayStart,
      continuesToNextDay: occurrence.endMinute > dayEnd,
    });
  }
  return intervals.sort((a, b) =>
    a.startMinute !== b.startMinute
      ? a.startMinute - b.startMinute
      : a.shiftId.localeCompare(b.shiftId),
  );
}

function timeIntervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function labelInterval(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): string {
  if (startDate === endDate) {
    return `${startTime}–${endTime}`;
  }
  return `${startDate} ${startTime} → ${endDate} ${endTime}`;
}

function firstDateOnWeekday(from: string, to: string | null, weekDay: IsoWeekday): string | null {
  let date = from;
  for (let i = 0; i < 7; i += 1) {
    if (to && compareIsoDates(date, to) > 0) {
      return null;
    }
    if (isoWeekday(date) === weekDay) {
      return date;
    }
    date = addDays(date, 1);
  }
  return null;
}

function nextIsoWeekday(day: IsoWeekday): IsoWeekday {
  return day === 7 ? 1 : ((day + 1) as IsoWeekday);
}

function weekDaysFor(rule: CareShiftRule): IsoWeekday[] {
  if (rule.assignmentType === 'ONCE') {
    return [isoWeekday(rule.startDate)];
  }
  return rule.weekDays ?? [];
}

/** Inclusive calendar range of occurrence start days (ONCE is a single day; open WEEKLY has null end). */
function occurrenceStartRange(rule: CareShiftRule): { start: string; end: string | null } {
  const normalized = normalizeRule(rule);
  if (normalized.assignmentType === 'ONCE') {
    return { start: normalized.startDate, end: normalized.startDate };
  }
  return { start: normalized.startDate, end: normalized.endDate };
}

/**
 * Earliest shared occurrence start day for two rules with identical hours, or null.
 * Intersects inclusive start ranges and weekdays; does not expand the whole series.
 */
function firstSharedOccurrenceStart(a: CareShiftRule, b: CareShiftRule): string | null {
  const rangeA = occurrenceStartRange(a);
  const rangeB = occurrenceStartRange(b);
  const start = compareIsoDates(rangeA.start, rangeB.start) > 0 ? rangeA.start : rangeB.start;
  const endCandidates = [rangeA.end, rangeB.end].filter((value): value is string => value != null);
  const end =
    endCandidates.length === 0
      ? null
      : endCandidates.reduce((min, value) => (compareIsoDates(value, min) < 0 ? value : min));
  if (end && compareIsoDates(end, start) < 0) {
    return null;
  }
  const daysA = new Set(weekDaysFor(a));
  const commonDays = weekDaysFor(b).filter((day) => daysA.has(day));
  if (commonDays.length === 0) {
    return null;
  }
  let earliest: string | null = null;
  for (const day of commonDays) {
    const sample = firstDateOnWeekday(start, end, day);
    if (sample && (earliest == null || compareIsoDates(sample, earliest) < 0)) {
      earliest = sample;
    }
  }
  return earliest;
}

/**
 * First day where draft and another shift share caregiver, start/end times and occurrence
 * start date — or null. Notes and assignment type do not distinguish identical occurrences.
 * Overnight shifts compare the full occurrence start day and times, not visual day fragments.
 */
export function findDuplicateStartDate(
  draft: CareShiftRule & { id?: string; caregiverId: string },
  others: readonly CareShiftRecordLike[],
): string | null {
  const draftRule = normalizeRule(draft);
  if (validateRule(draftRule)) {
    return null;
  }
  const draftId = draft.id ?? null;
  let earliest: string | null = null;

  for (const other of others) {
    if (draftId && other.id === draftId) {
      continue;
    }
    if (other.caregiverId !== draft.caregiverId) {
      continue;
    }
    if (other.startTime !== draftRule.startTime || other.endTime !== draftRule.endTime) {
      continue;
    }
    const otherRule = normalizeRule(other);
    if (validateRule(otherRule)) {
      continue;
    }
    const common = firstSharedOccurrenceStart(draftRule, otherRule);
    if (common && (earliest == null || compareIsoDates(common, earliest) < 0)) {
      earliest = common;
    }
  }
  return earliest;
}

/** Blocking save error when a duplicate occurrence start is found. */
export function formatDuplicateShiftMessage(
  date: string,
  startTime: string,
  endTime: string,
): string {
  return t('shifts:validation.duplicate', { date, startTime, endTime });
}

/**
 * Last calendar day that can still be covered.
 * ONCE uses startDate as the finite end (plus +1 day when overnight); open WEEKLY stays null.
 */
function coverageEndDate(rule: CareShiftRule): string | null {
  const normalized = normalizeRule(rule);
  if (normalized.assignmentType === 'ONCE') {
    return isOvernight(normalized.startTime, normalized.endTime)
      ? addDays(normalized.startDate, 1)
      : normalized.startDate;
  }
  if (!normalized.endDate) {
    return null;
  }
  return isOvernight(normalized.startTime, normalized.endTime)
    ? addDays(normalized.endDate, 1)
    : normalized.endDate;
}

/** Inclusive start / exclusive-ish end boundaries where the active rule set can change. */
function ruleChangeBoundaries(rule: CareShiftRule): string[] {
  const normalized = normalizeRule(rule);
  const out = new Set<string>([normalized.startDate, addDays(normalized.startDate, 1)]);
  const coveredEnd = coverageEndDate(normalized);
  if (coveredEnd) {
    out.add(coveredEnd);
    out.add(addDays(coveredEnd, 1));
  }
  if (normalized.endDate) {
    out.add(normalized.endDate);
    out.add(addDays(normalized.endDate, 1));
  }
  return [...out];
}

/**
 * Intersection of coverage windows, expanded for overnight spill past endDate and
 * allowing a probe day before the later startDate (overnight into the intersection).
 */
function coverageIntersection(
  a: CareShiftRule,
  b: CareShiftRule,
): { probeStart: string; probeEnd: string | null; start: string; end: string | null } | null {
  const start = compareIsoDates(a.startDate, b.startDate) > 0 ? a.startDate : b.startDate;
  const endCandidates = [coverageEndDate(a), coverageEndDate(b)].filter(
    (value): value is string => value != null,
  );
  const end =
    endCandidates.length === 0
      ? null
      : endCandidates.reduce((min, value) => (compareIsoDates(value, min) < 0 ? value : min));
  if (end && compareIsoDates(end, start) < 0) {
    return null;
  }
  const eitherOvernight =
    isOvernight(a.startTime, a.endTime) || isOvernight(b.startTime, b.endTime);
  const probeStart = eitherOvernight ? addDays(start, -1) : start;
  return { probeStart, probeEnd: end, start, end };
}

/** Weekdays whose occurrences or overnight spill may interact. */
function interactionWeekdays(rule: CareShiftRule): IsoWeekday[] {
  const days = weekDaysFor(rule);
  if (!isOvernight(rule.startTime, rule.endTime)) {
    return days;
  }
  return Array.from(new Set([...days, ...days.map(nextIsoWeekday)])).sort(
    (left, right) => left - right,
  ) as IsoWeekday[];
}

function addProbeDate(
  target: Set<string>,
  date: string,
  probeStart: string,
  probeEnd: string | null,
) {
  if (compareIsoDates(date, probeStart) < 0) {
    return;
  }
  if (probeEnd && compareIsoDates(date, probeEnd) > 0) {
    return;
  }
  target.add(date);
}

/**
 * Overlap warnings without materializing unbounded series.
 * Includes overnight spill across weekdays (Mon 22–06 vs Tue 05–09) and series edges.
 */
export function detectOverlapWarnings(
  draft: CareShiftRule & { id?: string },
  others: readonly CareShiftRecordLike[],
): ShiftWarning[] {
  const draftRule = normalizeRule(draft);
  if (validateRule(draftRule)) {
    return [];
  }
  const warnings: ShiftWarning[] = [];
  const draftId = draft.id ?? null;

  for (const other of others) {
    if (draftId && other.id === draftId) {
      continue;
    }
    const otherRule = normalizeRule(other);
    const range = coverageIntersection(draftRule, otherRule);
    if (!range) {
      continue;
    }

    const candidateDates = new Set<string>();
    if (draftRule.assignmentType === 'ONCE') {
      addProbeDate(candidateDates, draftRule.startDate, range.probeStart, range.probeEnd);
      if (isOvernight(draftRule.startTime, draftRule.endTime)) {
        addProbeDate(
          candidateDates,
          addDays(draftRule.startDate, 1),
          range.probeStart,
          range.probeEnd,
        );
      }
    }
    if (otherRule.assignmentType === 'ONCE') {
      addProbeDate(candidateDates, otherRule.startDate, range.probeStart, range.probeEnd);
      if (isOvernight(otherRule.startTime, otherRule.endTime)) {
        addProbeDate(
          candidateDates,
          addDays(otherRule.startDate, 1),
          range.probeStart,
          range.probeEnd,
        );
      }
    }

    const weekdayProbes = new Set<IsoWeekday>([
      ...interactionWeekdays(draftRule),
      ...interactionWeekdays(otherRule),
    ]);
    for (const day of weekdayProbes) {
      const sample = firstDateOnWeekday(range.start, range.end, day);
      if (sample) {
        addProbeDate(candidateDates, sample, range.probeStart, range.probeEnd);
      }
      // Spill may begin the day before the later startDate.
      const before = firstDateOnWeekday(range.probeStart, range.end, day);
      if (before) {
        addProbeDate(candidateDates, before, range.probeStart, range.probeEnd);
      }
    }

    // Series edges: start/end and ±1 for overnight spill past endDate / into start.
    for (const edge of [
      draftRule.startDate,
      draftRule.endDate,
      otherRule.startDate,
      otherRule.endDate,
      coverageEndDate(draftRule),
      coverageEndDate(otherRule),
    ]) {
      if (!edge) {
        continue;
      }
      for (const offset of [-1, 0, 1] as const) {
        addProbeDate(candidateDates, addDays(edge, offset), range.probeStart, range.probeEnd);
      }
    }

    const sortedDates = [...candidateDates].sort(compareIsoDates);
    let reported = false;
    for (const date of sortedDates) {
      const windowStart = addDays(date, -1);
      const windowEnd = date;
      const draftOcc = expandShiftsInRange(
        [{ ...draftRule, id: draftId ?? '__draft__', caregiverId: '__draft__' }],
        windowStart,
        windowEnd,
      );
      const otherOcc = expandShiftsInRange([other], windowStart, windowEnd);
      for (const a of draftOcc) {
        for (const b of otherOcc) {
          if (!timeIntervalsOverlap(a.startMinute, a.endMinute, b.startMinute, b.endMinute)) {
            continue;
          }
          const overlapDay =
            compareIsoDates(a.startDate, b.startDate) > 0 ? a.startDate : b.startDate;
          warnings.push({
            kind: 'overlap',
            otherShiftId: other.id,
            date: overlapDay,
            draftLabel: labelInterval(a.startDate, a.startTime, a.endDate, a.endTime),
            otherLabel: labelInterval(b.startDate, b.startTime, b.endDate, b.endTime),
            message: t('shifts:warnings.overlap', {
              date: overlapDay,
              draft: labelInterval(a.startDate, a.startTime, a.endDate, a.endTime),
              other: labelInterval(b.startDate, b.startTime, b.endDate, b.endTime),
            }),
          });
          reported = true;
          break;
        }
        if (reported) {
          break;
        }
      }
      if (reported) {
        break;
      }
    }
  }

  return warnings;
}

function unionIntervals(intervals: { startMinute: number; endMinute: number }[]): {
  startMinute: number;
  endMinute: number;
}[] {
  if (intervals.length === 0) {
    return [];
  }
  const sorted = [...intervals].sort((a, b) => a.startMinute - b.startMinute);
  const merged: { startMinute: number; endMinute: number }[] = [{ ...sorted[0]! }];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i]!;
    const last = merged[merged.length - 1]!;
    if (current.startMinute <= last.endMinute) {
      last.endMinute = Math.max(last.endMinute, current.endMinute);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/**
 * Gaps between covered intervals of the same day after union.
 * Does not require 24h coverage and ignores leading/trailing empty ends of the day.
 * Overnight leftovers are clipped to the day, so no false "night gap" is invented.
 */
export function detectGapWarningsForDay(
  shifts: readonly CareShiftRecordLike[],
  date: string,
): ShiftWarning[] {
  const covering = intervalsCoveringDay(shifts, date);
  const merged = unionIntervals(covering);
  if (merged.length < 2) {
    return [];
  }
  const warnings: ShiftWarning[] = [];
  for (let i = 0; i < merged.length - 1; i += 1) {
    const left = merged[i]!;
    const right = merged[i + 1]!;
    if (left.endMinute >= right.startMinute) {
      continue;
    }
    const fromLabel = formatTimeMinutes(left.endMinute);
    const toLabel = formatTimeMinutes(right.startMinute);
    warnings.push({
      kind: 'gap',
      date,
      fromLabel,
      toLabel,
      message: t('shifts:warnings.gap', { date, from: fromLabel, to: toLabel }),
    });
  }
  return warnings;
}

/**
 * Probe dates where the active shift set can change: sorted start/end+1 boundaries,
 * then up to 7 days (or until the next boundary) per segment — no year-long scan.
 */
export function collectGapProbeDates(
  rules: readonly CareShiftRule[],
  focusDate?: string,
): string[] {
  const dates = new Set<string>();
  if (focusDate) {
    dates.add(focusDate);
  }
  if (rules.length === 0) {
    return [...dates].sort(compareIsoDates);
  }

  const boundaries = new Set<string>();
  for (const rule of rules) {
    for (const edge of ruleChangeBoundaries(rule)) {
      boundaries.add(edge);
    }
  }
  const sorted = [...boundaries].sort(compareIsoDates);
  if (sorted.length === 0) {
    return [...dates].sort(compareIsoDates);
  }

  for (let index = 0; index < sorted.length; index += 1) {
    const segStart = sorted[index]!;
    const segEnd = sorted[index + 1] ?? null;
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDays(segStart, offset);
      if (segEnd && compareIsoDates(date, segEnd) >= 0) {
        break;
      }
      dates.add(date);
    }
  }

  return [...dates].sort(compareIsoDates);
}

function ruleCoversDay(rule: CareShiftRule, date: string): boolean {
  return (
    intervalsCoveringDay(
      [{ id: '__probe__', caregiverId: '__probe__', ...normalizeRule(rule) }],
      date,
    ).length > 0
  );
}

/**
 * Real-time warnings for a draft against the rest of the team calendar.
 * Overlaps are pattern-based. Gaps probe rule-change boundaries and representative weeks.
 * On edit, days covered by the ORIGINAL pattern (including withdrawn weekdays / shortened
 * ends / overnight spill) stay eligible so removing coverage still surfaces the hole.
 */
export function detectShiftWarnings(options: {
  draft: CareShiftRule & { id?: string; caregiverId?: string };
  existing: readonly CareShiftRecordLike[];
  excludeId?: string | null;
  focusDate: string;
}): ShiftWarning[] {
  const excludeId = options.excludeId ?? options.draft.id ?? null;
  const original =
    excludeId != null ? (options.existing.find((shift) => shift.id === excludeId) ?? null) : null;
  const originalRule = original ? normalizeRule(original) : null;
  const others = options.existing.filter((shift) => shift.id !== excludeId);
  const overlaps = detectOverlapWarnings(options.draft, others);

  const draftRule = normalizeRule(options.draft);
  const draftRecord: CareShiftRecordLike = {
    id: excludeId ?? '__draft__',
    caregiverId: options.draft.caregiverId ?? '__draft__',
    ...draftRule,
  };
  // Final calendar replaces the edited row with the draft (never keep original coverage).
  const withDraft = [...others, draftRecord];
  const probeRules: CareShiftRule[] = [draftRule, ...others.map((row) => normalizeRule(row))];
  // Original boundaries are probes only — they widen the search for withdrawn days.
  if (originalRule) {
    probeRules.push(originalRule);
  }
  const gapDates = collectGapProbeDates(probeRules, options.focusDate);
  const seen = new Set<string>();
  const gaps: ShiftWarning[] = [];
  for (const date of gapDates) {
    const affected =
      ruleCoversDay(draftRule, date) || (originalRule != null && ruleCoversDay(originalRule, date));
    if (!affected) {
      continue;
    }
    for (const warning of detectGapWarningsForDay(withDraft, date)) {
      if (warning.kind !== 'gap') {
        continue;
      }
      const key = `${warning.date}|${warning.fromLabel}|${warning.toLabel}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      gaps.push(warning);
    }
  }

  return [...overlaps, ...gaps];
}

/** Chronological outgoing/incoming pairs for a day (stable on ties). */
export type HandoverEdge = {
  outgoing: ShiftOccurrence | null;
  /** Real previous relief when uniquely determined (may be on another day). */
  previous: ShiftOccurrence | null;
  incoming: ShiftOccurrence | null;
  /** True when several candidates share the same boundary instant. */
  ambiguousOutgoing: boolean;
  ambiguousIncoming: boolean;
};

export type OccurrenceRef = { shiftId: string; startDate: string };

function occurrenceFromRule(shift: CareShiftRecordLike, startDate: string): ShiftOccurrence | null {
  const rule = normalizeRule(shift);
  if (!occursOn(rule, startDate)) {
    return null;
  }
  const interval = absoluteInterval(rule, startDate);
  return {
    shiftId: shift.id,
    caregiverId: shift.caregiverId,
    startDate,
    endDate: interval.endDate,
    startTime: rule.startTime,
    endTime: rule.endTime,
    isOvernight: interval.isOvernight,
    startMinute: interval.startMinute,
    endMinute: interval.endMinute,
  };
}

function isExcludedOccurrence(
  occurrence: ShiftOccurrence,
  exclude: OccurrenceRef | null | undefined,
): boolean {
  return Boolean(
    exclude && occurrence.shiftId === exclude.shiftId && occurrence.startDate === exclude.startDate,
  );
}

function maxIsoDate(a: string, b: string): string {
  return compareIsoDates(a, b) >= 0 ? a : b;
}

function minIsoDate(a: string, b: string): string {
  return compareIsoDates(a, b) <= 0 ? a : b;
}

/** Next occurrence starting at or after `afterMinute` via weekday arithmetic (no ±8-day window). */
export function findNextOccurrences(
  shifts: readonly CareShiftRecordLike[],
  afterMinute: number,
  exclude: OccurrenceRef | null = null,
): ShiftOccurrence[] {
  const afterDay = dayIndexToDate(Math.floor(afterMinute / 1440));
  const candidates: ShiftOccurrence[] = [];
  for (const shift of shifts) {
    const rule = normalizeRule(shift);
    if (rule.assignmentType === 'ONCE') {
      const occurrence = occurrenceFromRule(shift, rule.startDate);
      if (
        occurrence &&
        occurrence.startMinute >= afterMinute &&
        !isExcludedOccurrence(occurrence, exclude)
      ) {
        candidates.push(occurrence);
      }
      continue;
    }
    const weekDays = rule.weekDays ?? [];
    if (weekDays.length === 0) {
      continue;
    }
    let from = maxIsoDate(afterDay, rule.startDate);
    // If today's occurrence already started before afterMinute, search from tomorrow.
    const sameDay = occurrenceFromRule(shift, from);
    if (sameDay && sameDay.startMinute < afterMinute) {
      from = addDays(from, 1);
    }
    let probe = from;
    for (let guard = 0; guard < 14; guard += 1) {
      if (rule.endDate && compareIsoDates(probe, rule.endDate) > 0) {
        break;
      }
      if (weekDays.includes(isoWeekday(probe))) {
        const occurrence = occurrenceFromRule(shift, probe);
        if (
          occurrence &&
          occurrence.startMinute >= afterMinute &&
          !isExcludedOccurrence(occurrence, exclude)
        ) {
          candidates.push(occurrence);
          break;
        }
      }
      probe = addDays(probe, 1);
    }
  }
  if (candidates.length === 0) {
    return [];
  }
  const minStart = Math.min(...candidates.map((item) => item.startMinute));
  return candidates
    .filter((item) => item.startMinute === minStart)
    .sort((a, b) => a.shiftId.localeCompare(b.shiftId));
}

/** Previous occurrence ending at or before `beforeMinute` via weekday arithmetic. */
export function findPreviousOccurrences(
  shifts: readonly CareShiftRecordLike[],
  beforeMinute: number,
  exclude: OccurrenceRef | null = null,
): ShiftOccurrence[] {
  const beforeDay = dayIndexToDate(Math.floor(Math.max(beforeMinute - 1, 0) / 1440));
  const candidates: ShiftOccurrence[] = [];
  for (const shift of shifts) {
    const rule = normalizeRule(shift);
    if (rule.assignmentType === 'ONCE') {
      const occurrence = occurrenceFromRule(shift, rule.startDate);
      if (
        occurrence &&
        occurrence.endMinute <= beforeMinute &&
        !isExcludedOccurrence(occurrence, exclude)
      ) {
        candidates.push(occurrence);
      }
      continue;
    }
    const weekDays = rule.weekDays ?? [];
    if (weekDays.length === 0) {
      continue;
    }
    let to = rule.endDate ? minIsoDate(beforeDay, rule.endDate) : beforeDay;
    if (compareIsoDates(to, rule.startDate) < 0) {
      continue;
    }
    let probe = to;
    for (let guard = 0; guard < 14; guard += 1) {
      if (compareIsoDates(probe, rule.startDate) < 0) {
        break;
      }
      if (weekDays.includes(isoWeekday(probe))) {
        const occurrence = occurrenceFromRule(shift, probe);
        if (
          occurrence &&
          occurrence.endMinute <= beforeMinute &&
          !isExcludedOccurrence(occurrence, exclude)
        ) {
          candidates.push(occurrence);
          break;
        }
      }
      probe = addDays(probe, -1);
    }
  }
  if (candidates.length === 0) {
    return [];
  }
  const maxEnd = Math.max(...candidates.map((item) => item.endMinute));
  return candidates
    .filter((item) => item.endMinute === maxEnd)
    .sort((a, b) => a.shiftId.localeCompare(b.shiftId));
}

/**
 * For each occurrence covering `date`, resolve real previous/next handovers across days.
 * Excludes only the current occurrence of a series (not the whole pattern). Ties stay ambiguous.
 */
export function buildHandoverEdges(
  shifts: readonly CareShiftRecordLike[],
  date: string,
): HandoverEdge[] {
  const prev = addDays(date, -1);
  const dayStart = dateToDayIndex(date) * 1440;
  const dayEnd = dayStart + 1440;
  const coveringStarts = expandShiftsInRange(shifts, prev, date)
    .filter((occurrence) => occurrence.startMinute < dayEnd && occurrence.endMinute > dayStart)
    .sort((a, b) =>
      a.startMinute !== b.startMinute
        ? a.startMinute - b.startMinute
        : a.shiftId.localeCompare(b.shiftId),
    );

  return coveringStarts.map((self) => {
    const exclude: OccurrenceRef = { shiftId: self.shiftId, startDate: self.startDate };
    const previous = findPreviousOccurrences(shifts, self.startMinute, exclude);
    const next = findNextOccurrences(shifts, self.endMinute, exclude);
    return {
      outgoing: self,
      previous: previous.length === 1 ? previous[0]! : null,
      incoming: next.length === 1 ? next[0]! : null,
      ambiguousOutgoing: previous.length > 1,
      ambiguousIncoming: next.length > 1,
    };
  });
}

export function startOfIsoWeek(date: string): string {
  const weekday = isoWeekday(date);
  return addDays(date, 1 - weekday);
}

export function weekDates(date: string): string[] {
  const start = startOfIsoWeek(date);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export type ShiftSyncStatus = {
  /** Always present: last update clock or "aún sin sincronizar". */
  lastUpdateLine: string;
  /** Offline banner; independent from the last-update line. */
  offlineNotice: string | null;
  /** First access with no successful care_shifts sync yet. */
  notDownloadedMessage: string | null;
  hasDownloaded: boolean;
};

export function formatShiftSyncStatus(options: {
  offline: boolean;
  lastSyncedAt: number | null;
  now?: Date;
}): ShiftSyncStatus {
  const { offline, lastSyncedAt } = options;
  const hasDownloaded = lastSyncedAt != null;
  const lastUpdateLine = hasDownloaded
    ? t('shifts:sync.lastUpdate', {
        value: new Date(lastSyncedAt).toLocaleString(getDateBcp47Tag(), {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      })
    : t('shifts:sync.neverSynced');
  return {
    lastUpdateLine,
    offlineNotice: offline ? t('shifts:sync.offline') : null,
    notDownloadedMessage: hasDownloaded ? null : t('shifts:sync.notDownloaded'),
    hasDownloaded,
  };
}
