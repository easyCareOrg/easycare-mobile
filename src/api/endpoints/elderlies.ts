import { apiGet, apiPut } from '@/api/client';
import type { ElderlyResponse, UpdateElderlyRequest } from '@/api/types';

export function getCoordinatedElderlies(): Promise<ElderlyResponse[]> {
  return apiGet<ElderlyResponse[]>('/api/elderlies');
}

export function updateElderly(
  elderlyId: string,
  payload: UpdateElderlyRequest,
): Promise<ElderlyResponse> {
  return apiPut<ElderlyResponse>(`/api/elderlies/${elderlyId}`, payload);
}
