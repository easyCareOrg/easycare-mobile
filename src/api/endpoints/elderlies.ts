import { apiPut } from '@/api/client';
import type { ElderlyResponse, UpdateElderlyRequest } from '@/api/types';

export function updateElderly(
  elderlyId: string,
  payload: UpdateElderlyRequest,
): Promise<ElderlyResponse> {
  return apiPut<ElderlyResponse>(`/api/elderlies/${elderlyId}`, payload);
}
