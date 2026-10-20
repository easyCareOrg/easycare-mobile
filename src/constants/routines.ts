import type { RoutineRecurrence, TaskStatus } from '@/api/types';

export const RECURRENCE_LABELS: Record<RoutineRecurrence, string> = {
  DAILY: 'Diaria',
  WEEKLY: 'Semanal',
  CUSTOM: 'Personalizada',
};

export const RECURRENCE_OPTIONS: RoutineRecurrence[] = ['DAILY', 'WEEKLY', 'CUSTOM'];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: 'Pendiente',
  COMPLETED: 'Completada',
  SKIPPED: 'Omitida',
};

export const DEFAULT_ROUTINE_TIME = '08:00';
