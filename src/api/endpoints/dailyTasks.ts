import { apiDelete, apiGet, apiPost } from '@/api/client';
import type { CreateDailyTaskRequest, DailyTask } from '@/api/types';

/** Tasks of an elderly person for one day (`yyyy-MM-dd`), sorted by routine time by the backend. */
export function getDailyTasks(elderlyId: string, date: string): Promise<DailyTask[]> {
  return apiGet<DailyTask[]>('/api/daily-tasks', { params: { elderlyId, date } });
}

/** A task is always generated from a routine. */
export function createDailyTask(payload: CreateDailyTaskRequest): Promise<DailyTask> {
  return apiPost<DailyTask>('/api/daily-tasks', payload);
}

export function deleteDailyTask(id: string): Promise<void> {
  return apiDelete(`/api/daily-tasks/${id}`);
}
