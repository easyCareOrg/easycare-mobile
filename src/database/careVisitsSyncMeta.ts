import { database } from './index';

/** Per account + elderly marker; wiped with the local database on logout/account switch. */
const keyFor = (userId: string, elderlyId: string) =>
  `kedeia.careVisits.lastSyncedAt:${userId}:${elderlyId}`;

const BOOTSTRAP_KEY = 'kedeia.careVisits.bootstrapped';
/** True only after a pull that actually included the care_visits table. */
const HYDRATED_KEY = 'kedeia.careVisits.hydrated';

export async function loadCareVisitsLastSyncedAt(
  userId: string,
  elderlyId: string,
): Promise<number | null> {
  const value = await database.localStorage.get<number>(keyFor(userId, elderlyId));
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function saveCareVisitsLastSyncedAt(
  userId: string,
  elderlyId: string,
  syncedAt: number,
): Promise<void> {
  await database.localStorage.set(keyFor(userId, elderlyId), syncedAt);
}

export async function markCareVisitsSyncedForScope(
  userId: string,
  elderlyIds: readonly string[],
  syncedAt: number = Date.now(),
): Promise<void> {
  await Promise.all(
    elderlyIds.map((elderlyId) => saveCareVisitsLastSyncedAt(userId, elderlyId, syncedAt)),
  );
  await markCareVisitsHydrated();
}

export async function hasBootstrappedCareVisits(): Promise<boolean> {
  return (await database.localStorage.get<boolean>(BOOTSTRAP_KEY)) === true;
}

/** Marks care_visits bootstrap complete (received or legacy omit settled). */
export async function markCareVisitsBootstrapped(): Promise<void> {
  await database.localStorage.set(BOOTSTRAP_KEY, true);
}

export async function hasHydratedCareVisits(): Promise<boolean> {
  return (await database.localStorage.get<boolean>(HYDRATED_KEY)) === true;
}

/** Bootstrap + hydrated after a sync that included the care_visits table. */
export async function markCareVisitsHydrated(): Promise<void> {
  await markCareVisitsBootstrapped();
  await database.localStorage.set(HYDRATED_KEY, true);
}
