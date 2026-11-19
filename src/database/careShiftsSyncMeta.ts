import { database } from './index';

/** Per account + elderly marker; wiped with the local database on logout/account switch. */
const keyFor = (userId: string, elderlyId: string) =>
  `kedeia.careShifts.lastSyncedAt:${userId}:${elderlyId}`;

const BOOTSTRAP_KEY = 'kedeia.careShifts.bootstrapped';

export async function loadCareShiftsLastSyncedAt(
  userId: string,
  elderlyId: string,
): Promise<number | null> {
  const value = await database.localStorage.get<number>(keyFor(userId, elderlyId));
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function saveCareShiftsLastSyncedAt(
  userId: string,
  elderlyId: string,
  syncedAt: number,
): Promise<void> {
  await database.localStorage.set(keyFor(userId, elderlyId), syncedAt);
}

export async function markCareShiftsSyncedForScope(
  userId: string,
  elderlyIds: readonly string[],
  syncedAt: number = Date.now(),
): Promise<void> {
  await Promise.all(
    elderlyIds.map((elderlyId) => saveCareShiftsLastSyncedAt(userId, elderlyId, syncedAt)),
  );
  await markCareShiftsBootstrapped();
}

export async function hasBootstrappedCareShifts(): Promise<boolean> {
  return (await database.localStorage.get<boolean>(BOOTSTRAP_KEY)) === true;
}

/** Marks care_shifts as received after a successful sync that included the table. */
export async function markCareShiftsBootstrapped(): Promise<void> {
  await database.localStorage.set(BOOTSTRAP_KEY, true);
}
