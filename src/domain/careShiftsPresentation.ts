/**
 * Presentation helpers for the care-shifts calendar UI.
 * Pure functions only — no React, WatermelonDB or side effects.
 */

import {
  WEEKDAY_LABELS,
  addDays,
  buildHandoverEdges,
  intervalsCoveringDay,
  type CareShiftRecordLike,
  type DayInterval,
  type HandoverEdge,
  type IsoWeekday,
  type ShiftWarning,
  weekDates,
  weekdayLabels,
} from '@/domain/careShifts';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { t } from '@/i18n/core';

/** Visual order matching mockups: D L M X J V S (ISO values unchanged). */
export const WEEKDAY_CHIP_ORDER: readonly IsoWeekday[] = [7, 1, 2, 3, 4, 5, 6];

export const WEEKDAY_CHIP_SHORT = weekdayLabels('initial');

export const WEEKDAY_CHIP_A11Y = weekdayLabels('long');

export type CaregiverNameLookup = {
  caregiversById: ReadonlyMap<string, { firstName: string; lastName: string }>;
  membersById: ReadonlyMap<string, string>;
};

/** Full display name — never substitutes "Tú". */
export function resolveCaregiverFullName(caregiverId: string, lookup: CaregiverNameLookup): string {
  const user = lookup.caregiversById.get(caregiverId);
  if (user) {
    const full = `${user.firstName} ${user.lastName}`.trim();
    if (full) {
      return full;
    }
  }
  return lookup.membersById.get(caregiverId) ?? t('careCircle:roles.caregiver');
}

/** Day heading, e.g. "Martes, 17 de noviembre". */
export function formatShiftDayTitle(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const formatted = new Date(year, month - 1, day).toLocaleDateString(getDateBcp47Tag(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/** Long date for detail rows, e.g. "lunes, 2 de noviembre". */
export function formatShiftDetailDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(getDateBcp47Tag(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export type ShiftTimeLabels = {
  startLabel: string;
  endLabel: string;
  /** Compact hint under times when overnight or continuation. */
  hint: string | null;
};

export function formatAgendaTimeLabels(interval: DayInterval): ShiftTimeLabels {
  if (interval.continuesFromPreviousDay) {
    return {
      startLabel: interval.absoluteStartTime,
      endLabel: interval.absoluteEndTime,
      hint: t('shifts:agenda.continuesFromPreviousDay'),
    };
  }
  if (interval.isOvernight || interval.continuesToNextDay) {
    return {
      startLabel: interval.absoluteStartTime,
      endLabel: interval.absoluteEndTime,
      hint: t('shifts:agenda.plusOneDay'),
    };
  }
  return {
    startLabel: interval.absoluteStartTime,
    endLabel: interval.absoluteEndTime,
    hint: null,
  };
}

export function formatDetailSchedule(options: {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}): string {
  if (options.startDate === options.endDate) {
    return `${options.startTime} – ${options.endTime}`;
  }
  return t('shifts:detail.overnightSchedule', {
    start: options.startTime,
    end: options.endTime,
    endDate: formatShiftDetailDate(options.endDate),
  });
}

/**
 * Compact handover line for agenda rows.
 * Never invents a single relief when several candidates share the boundary.
 */
export function formatHandoverSummary(options: {
  previousName: string | null;
  incomingName: string | null;
  incomingTime: string | null;
  ambiguousPrevious: boolean;
  ambiguousIncoming: boolean;
}): string {
  const startPart = options.ambiguousPrevious
    ? t('shifts:handover.severalPrevious')
    : options.previousName
      ? t('shifts:handover.receivesFrom', { name: options.previousName })
      : t('shifts:handover.coverageStart');

  const endPart = options.ambiguousIncoming
    ? t('shifts:handover.severalIncoming')
    : options.incomingName && options.incomingTime
      ? t('shifts:handover.relief', { name: options.incomingName, time: options.incomingTime })
      : t('shifts:handover.coverageEnd');

  return `${startPart} · ${endPart}`;
}

/** True only when the neighbour shares the exact boundary instant (no gap). */
export function isContiguousHandover(
  outgoingStartMinute: number,
  outgoingEndMinute: number,
  neighbour: { startMinute: number; endMinute: number } | null,
  side: 'previous' | 'incoming',
): boolean {
  if (!neighbour) {
    return false;
  }
  if (side === 'previous') {
    return neighbour.endMinute === outgoingStartMinute;
  }
  return neighbour.startMinute === outgoingEndMinute;
}

/**
 * Presentation-only relief line: the engine may return chronological neighbours across gaps;
 * only contiguous (or ambiguous) boundaries are shown as handovers.
 */
export function handoverSummaryForEdge(edge: HandoverEdge, lookup: CaregiverNameLookup): string {
  const outgoing = edge.outgoing;
  if (!outgoing) {
    return formatHandoverSummary({
      previousName: null,
      incomingName: null,
      incomingTime: null,
      ambiguousPrevious: false,
      ambiguousIncoming: false,
    });
  }

  const contiguousPrevious =
    !edge.ambiguousOutgoing &&
    isContiguousHandover(outgoing.startMinute, outgoing.endMinute, edge.previous, 'previous');
  const contiguousIncoming =
    !edge.ambiguousIncoming &&
    isContiguousHandover(outgoing.startMinute, outgoing.endMinute, edge.incoming, 'incoming');

  return formatHandoverSummary({
    previousName:
      contiguousPrevious && edge.previous
        ? resolveCaregiverFullName(edge.previous.caregiverId, lookup)
        : null,
    incomingName:
      contiguousIncoming && edge.incoming
        ? resolveCaregiverFullName(edge.incoming.caregiverId, lookup)
        : null,
    incomingTime: contiguousIncoming && edge.incoming ? edge.incoming.startTime : null,
    ambiguousPrevious: edge.ambiguousOutgoing,
    ambiguousIncoming: edge.ambiguousIncoming,
  });
}

/** Stable identity of current warnings for save-confirmation (draft + sync changes). */
export function fingerprintShiftWarnings(warnings: readonly ShiftWarning[]): string {
  return warnings
    .map((warning) => {
      if (warning.kind === 'overlap') {
        return [
          'overlap',
          warning.otherShiftId,
          warning.date,
          warning.draftLabel,
          warning.otherLabel,
        ].join('|');
      }
      return ['gap', warning.date, warning.fromLabel, warning.toLabel].join('|');
    })
    .sort()
    .join(';');
}

export type ShiftDraftFingerprintInput = {
  caregiverId: string;
  assignmentType: string;
  startDate: string;
  endDate: string | null;
  weekDays: readonly number[] | null;
  startTime: string;
  endTime: string;
  notes: string | null;
};

/** Confirmation must match both the draft and the current warning set (e.g. after sync). */
export function buildShiftSaveConfirmKey(
  draft: ShiftDraftFingerprintInput,
  warnings: readonly ShiftWarning[],
): string {
  const draftKey = [
    draft.caregiverId,
    draft.assignmentType,
    draft.startDate,
    draft.endDate ?? '',
    (draft.weekDays ?? []).join(','),
    draft.startTime,
    draft.endTime,
    draft.notes ?? '',
  ].join('|');
  return `${draftKey}::${fingerprintShiftWarnings(warnings)}`;
}

export type ShiftAgendaRow = {
  /** Stable list identity: shift + occurrence start date + viewed day. */
  key: string;
  shiftId: string;
  caregiverId: string;
  viewDate: string;
  occurrenceStartDate: string;
  absoluteStartDate: string;
  absoluteStartTime: string;
  absoluteEndDate: string;
  absoluteEndTime: string;
  startLabel: string;
  endLabel: string;
  timeHint: string | null;
  handoverLine: string;
  isOvernight: boolean;
  continuesFromPreviousDay: boolean;
  continuesToNextDay: boolean;
};

export type ShiftAgendaDayGroup = {
  date: string;
  title: string;
  rows: ShiftAgendaRow[];
};

function edgeForInterval(
  edges: readonly HandoverEdge[],
  interval: DayInterval,
): HandoverEdge | null {
  return (
    edges.find(
      (edge) =>
        edge.outgoing != null &&
        edge.outgoing.shiftId === interval.shiftId &&
        edge.outgoing.startDate === interval.absoluteStartDate,
    ) ?? null
  );
}

/**
 * Build agenda groups for an ISO week around `anchorDate`.
 * Days without coverage are omitted; overnight leftovers stay visible on the next day.
 */
export function buildShiftAgenda(options: {
  records: readonly CareShiftRecordLike[];
  anchorDate: string;
  lookup: CaregiverNameLookup;
}): ShiftAgendaDayGroup[] {
  const days = weekDates(options.anchorDate);
  const groups: ShiftAgendaDayGroup[] = [];

  for (const date of days) {
    const intervals = intervalsCoveringDay(options.records, date);
    if (intervals.length === 0) {
      continue;
    }
    const edges = buildHandoverEdges(options.records, date);
    const rows: ShiftAgendaRow[] = intervals.map((interval) => {
      const times = formatAgendaTimeLabels(interval);
      const edge = edgeForInterval(edges, interval);
      const handoverLine = edge
        ? handoverSummaryForEdge(edge, options.lookup)
        : formatHandoverSummary({
            previousName: null,
            incomingName: null,
            incomingTime: null,
            ambiguousPrevious: false,
            ambiguousIncoming: false,
          });
      return {
        key: `${interval.shiftId}|${interval.absoluteStartDate}|${date}`,
        shiftId: interval.shiftId,
        caregiverId: interval.caregiverId,
        viewDate: date,
        occurrenceStartDate: interval.absoluteStartDate,
        absoluteStartDate: interval.absoluteStartDate,
        absoluteStartTime: interval.absoluteStartTime,
        absoluteEndDate: interval.absoluteEndDate,
        absoluteEndTime: interval.absoluteEndTime,
        startLabel: times.startLabel,
        endLabel: times.endLabel,
        timeHint: times.hint,
        handoverLine,
        isOvernight: interval.isOvernight,
        continuesFromPreviousDay: interval.continuesFromPreviousDay,
        continuesToNextDay: interval.continuesToNextDay,
      };
    });
    groups.push({
      date,
      title: formatShiftDayTitle(date),
      rows,
    });
  }

  return groups;
}

export function formatWeeklyDaysLabel(weekDays: readonly IsoWeekday[] | null | undefined): string {
  if (!weekDays || weekDays.length === 0) {
    return t('shifts:pattern.noDays');
  }
  return [...weekDays]
    .sort((a, b) => a - b)
    .map((day) => WEEKDAY_LABELS[day])
    .join(', ');
}

export function formatAssignmentTypeLabel(assignmentType: string): string {
  return assignmentType === 'WEEKLY'
    ? t('shifts:assignmentType.weekly')
    : t('shifts:assignmentType.once');
}

export function formatPatternValidity(options: {
  startDate: string;
  endDate: string | null;
  weekDays: readonly IsoWeekday[] | null;
}): string {
  const days = formatWeeklyDaysLabel(options.weekDays);
  const start = formatShiftDetailDate(options.startDate);
  if (options.endDate) {
    return t('shifts:pattern.validityBounded', {
      days,
      start,
      end: formatShiftDetailDate(options.endDate),
    });
  }
  return t('shifts:pattern.validityOpen', { days, start });
}

/** Enrich overlap/gap copy for the form without changing detectShiftWarnings. */
export function presentShiftWarning(
  warning: ShiftWarning,
  otherCaregiverName: string | null,
): string {
  if (warning.kind === 'overlap') {
    const params = { name: otherCaregiverName, other: warning.otherLabel, date: warning.date };
    if (otherCaregiverName) {
      return warning.date
        ? t('shifts:warnings.overlapWithNameOnDate', params)
        : t('shifts:warnings.overlapWithName', params);
    }
    return warning.date
      ? t('shifts:warnings.overlapOtherOnDate', params)
      : t('shifts:warnings.overlapOther', params);
  }
  return t('shifts:warnings.gapAttention', {
    from: warning.fromLabel,
    to: warning.toLabel,
    date: warning.date,
  });
}

export function agendaRangeLabel(anchorDate: string): { start: string; end: string } {
  const days = weekDates(anchorDate);
  return { start: days[0]!, end: days[6]! };
}

export function shiftWeekNavDate(anchorDate: string, deltaWeeks: number): string {
  return addDays(anchorDate, deltaWeeks * 7);
}
