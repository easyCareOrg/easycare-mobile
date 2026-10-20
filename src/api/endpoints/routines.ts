import { mockDailyTasks, mockRoutines, nextMockId } from '@/api/mocks/dailyTasks';
import type { CreateRoutineRequest, RoutineResponse, UpdateRoutineRequest } from '@/api/types';

/** POST /api/routines */
export async function createRoutine(payload: CreateRoutineRequest): Promise<RoutineResponse> {
  // TODO(api): return apiPost<RoutineResponse>('/api/routines', payload);
  const created: RoutineResponse = { id: nextMockId('r'), ...payload };
  mockRoutines.push(created);
  return created;
}

/** PUT /api/routines/{id} */
export async function updateRoutine(
  id: string,
  payload: UpdateRoutineRequest,
): Promise<RoutineResponse> {
  // TODO(api): return apiPut<RoutineResponse>(`/api/routines/${id}`, payload);
  const index = mockRoutines.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new Error('Rutina no encontrada');
  }
  const updated: RoutineResponse = { ...mockRoutines[index], ...payload };
  mockRoutines[index] = updated;

  // El backend devuelve las tareas con los datos de su rutina; el mock replica ese comportamiento.
  mockDailyTasks.forEach((item, taskIndex) => {
    if (item.routineId === id) {
      mockDailyTasks[taskIndex] = {
        ...item,
        routineTitle: updated.title,
        routineDescription: updated.description,
        scheduledTime: updated.scheduledTime,
        recurrence: updated.recurrence,
      };
    }
  });
  return updated;
}
