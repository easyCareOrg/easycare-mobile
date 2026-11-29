import type {
  IsoWeekday,
  RecurrenceRule,
  RecurrenceRuleError,
  RoutineRecurrence,
  TaskStatus,
} from '@/domain/recurrence';
import { t } from '@/i18n/core';
import { formatIsoDate } from '@/utils/time';

export function recurrenceLabel(recurrence: RoutineRecurrence): string {
  return t(`activities:recurrence.types.${recurrence}`);
}

export const RECURRENCE_OPTIONS: RoutineRecurrence[] = ['CUSTOM', 'DAILY', 'WEEKLY', 'MONTHLY'];

const WEEKDAY_KEYS = {
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
  7: 'sun',
} as const satisfies Record<IsoWeekday, string>;

/** ISO weekday (1 = Monday) → short label (initial in Spanish). */
export function weekdayLabel(day: IsoWeekday): string {
  return t(`activities:recurrence.weekdaysShort.${WEEKDAY_KEYS[day]}`);
}

export function taskStatusLabel(status: TaskStatus): string {
  return t(`activities:status.${status}`);
}

export function recurrenceErrorMessage(error: RecurrenceRuleError): string {
  return t(`activities:recurrence.errors.${error}`);
}

export const DEFAULT_ROUTINE_TIME = '08:00';

const MAX_DATES_SHOWN = 3;

/** Short description of a rule for cards, e.g. "Semanal · L, X, V · hasta 31/12/2026". */
export function describeRule(rule: RecurrenceRule, today: string): string {
  const parts: string[] = [recurrenceLabel(rule.recurrence)];

  switch (rule.recurrence) {
    case 'CUSTOM': {
      const shown = rule.specificDates.slice(0, MAX_DATES_SHOWN).map(formatIsoDate);
      const hidden = rule.specificDates.length - shown.length;
      parts.push(hidden > 0 ? `${shown.join(', ')} +${hidden}` : shown.join(', '));
      break;
    }
    case 'WEEKLY':
      parts.push(rule.weekDays.map(weekdayLabel).join(', '));
      break;
    case 'MONTHLY':
      parts.push(
        rule.isEndOfMonth
          ? t('activities:recurrence.summary.endOfMonth')
          : t('activities:recurrence.summary.monthDay', { day: rule.monthDay ?? '?' }),
      );
      break;
    default:
      break;
  }

  if (rule.recurrence !== 'CUSTOM') {
    if (rule.startDate && rule.startDate > today) {
      parts.push(t('activities:recurrence.summary.from', { date: formatIsoDate(rule.startDate) }));
    }
    if (rule.endDate) {
      parts.push(t('activities:recurrence.summary.until', { date: formatIsoDate(rule.endDate) }));
    }
  }

  return parts.join(' · ');
}
