import { apiClient } from '@/api/client';
import type { HealthResponse } from '@/api/types';

/**
 * Public Spring Boot Actuator endpoint (no JWT required).
 * Used to verify device ↔ backend connectivity.
 */
export async function getHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>('/actuator/health');
  return data;
}
