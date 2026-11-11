import { useSyncExternalStore } from 'react';
import { coldStartTracker, type ColdStartSnapshot } from '@/api/coldStart';

export function useColdStartStatus(): ColdStartSnapshot {
  return useSyncExternalStore(coldStartTracker.subscribe, coldStartTracker.getSnapshot);
}
