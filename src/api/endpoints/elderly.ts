import { mockFamilyCoordinator } from '@/api/mocks/dailyTasks';
import type { FamilyCoordinatorResponse } from '@/api/types';

/** GET /api/elderly/family-coordinator */
export async function getFamilyCoordinator(): Promise<FamilyCoordinatorResponse> {
  // TODO(api): return apiGet<FamilyCoordinatorResponse>('/api/elderly/family-coordinator');
  return mockFamilyCoordinator;
}
