import { apiGet } from '@/api/client';
import type { FamilyCoordinatorResponse } from '@/api/types';

/** Logged-in family coordinator and the elderly person under their care. */
export function getFamilyCoordinator(): Promise<FamilyCoordinatorResponse> {
  return apiGet<FamilyCoordinatorResponse>('/api/elderly/family-coordinator');
}
