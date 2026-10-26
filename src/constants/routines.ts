import type {
  IsoWeekday,
  RecurrenceRule,
  RoutineRecurrence,
  TaskStatus,
} from '@/domain/recurrence';
import { formatIsoDate } from '@/utils/time';

export const RECURRENCE_LABELS: Record<RoutineRecurrence, string> = {
  CUSTOM: 'Personalizada',
  DAILY: 'Diaria',
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensual',
};

export const RECURRENCE_OPTIONS: RoutineRecurrence[] = ['CUSTOM', 'DAILY', 'WEEKLY', 'MONTHLY'];

/** ISO weekday (1 = Monday) → initial used in Spain. */
export const WEEKDAY_LABELS: Record<IsoWeekday, string> = {
  1: 'L',
  2: 'M',
  3: 'X',
  4: 'J',
  5: 'V',
  6: 'S',
  7: 'D',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: 'Pendiente',
  COMPLETED: 'Completada',
  SKIPPED: 'Omitida',
};

export const DEFAULT_ROUTINE_TIME = '08:00';

const MAX_DATES_SHOWN = 3;

/** Short description of a rule for cards, e.g. "Semanal · L, X, V · hasta 31/12/2026". */
export function describeRule(rule: RecurrenceRule, today: string): string {
  const parts: string[] = [RECURRENCE_LABELS[rule.recurrence]];

  switch (rule.recurrence) {
    case 'CUSTOM': {
      const shown = rule.specificDates.slice(0, MAX_DATES_SHOWN).map(formatIsoDate);
      const hidden = rule.specificDates.length - shown.length;
      parts.push(hidden > 0 ? `${shown.join(', ')} +${hidden}` : shown.join(', '));
      break;
    }
    case 'WEEKLY':
      parts.push(rule.weekDays.map((day) => WEEKDAY_LABELS[day]).join(', '));
      break;
    case 'MONTHLY':
      parts.push(rule.isEndOfMonth ? 'fin de mes' : `día ${rule.monthDay ?? '?'}`);
      break;
    default:
      break;
  }

  if (rule.recurrence !== 'CUSTOM') {
    if (rule.startDate && rule.startDate > today) {
      parts.push(`desde ${formatIsoDate(rule.startDate)}`);
    }
    if (rule.endDate) {
      parts.push(`hasta ${formatIsoDate(rule.endDate)}`);
    }
  }

  return parts.join(' · ');
}
