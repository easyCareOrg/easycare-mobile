import { apiPost, apiPut } from '@/api/client';
import type { CreateRoutineRequest, RoutineResponse, UpdateRoutineRequest } from '@/api/types';

export function createRoutine(payload: CreateRoutineRequest): Promise<RoutineResponse> {
  return apiPost<RoutineResponse>('/api/routines', payload);
}

export function updateRoutine(id: string, payload: UpdateRoutineRequest): Promise<RoutineResponse> {
  return apiPut<RoutineResponse>(`/api/routines/${id}`, payload);
}
