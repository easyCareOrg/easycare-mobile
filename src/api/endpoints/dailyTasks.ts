import { mockDailyTasks, mockRoutines, nextMockId } from '@/api/mocks/dailyTasks';
import type { CreateDailyTaskRequest, DailyTask } from '@/api/types';

/** GET /api/daily-tasks?elderlyId=&date= (the backend sorts by routine time). */
export async function getDailyTasks(elderlyId: string, date: string): Promise<DailyTask[]> {
  // TODO(api): return apiGet<DailyTask[]>('/api/daily-tasks', { params: { elderlyId, date } });
  return mockDailyTasks
    .filter((item) => item.elderlyId === elderlyId && item.scheduledDate === date)
    .sort((a, b) => (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99'));
}

/** POST /api/daily-tasks (a task is always generated from a routine). */
export async function createDailyTask(payload: CreateDailyTaskRequest): Promise<DailyTask> {
  // TODO(api): return apiPost<DailyTask>('/api/daily-tasks', payload);
  const source = mockRoutines.find((item) => item.id === payload.routineId);
  if (!source) {
    throw new Error('Rutina no encontrada');
  }
  const created: DailyTask = {
    id: nextMockId('t'),
    elderlyId: payload.elderlyId,
    routineId: source.id,
    routineTitle: source.title,
    routineDescription: source.description,
    scheduledTime: source.scheduledTime,
    recurrence: source.recurrence,
    caregiverId: payload.caregiverId ?? null,
    caregiverName: null,
    scheduledDate: payload.scheduledDate,
    status: 'PENDING',
    completedAt: null,
    notes: payload.notes ?? null,
  };
  mockDailyTasks.push(created);
  return created;
}

/** DELETE /api/daily-tasks/{id} */
export async function deleteDailyTask(id: string): Promise<void> {
  // TODO(api): await apiDelete(`/api/daily-tasks/${id}`);
  const index = mockDailyTasks.findIndex((item) => item.id === id);
  if (index !== -1) {
    mockDailyTasks.splice(index, 1);
  }
}
