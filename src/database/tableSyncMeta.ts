import { database } from './index';

/**
 * Tables added after devices already had a sync cursor. Each one is downloaded once in full
 * (snapshot) and keeps its own "last downloaded" marker per account + elderly, so its screen can
 * tell "never downloaded" apart from "downloaded but empty".
 */
export const BOOTSTRAP_TABLES = ['care_shifts', 'time_entries', 'visits', 'pantry_items'] as const;
export type BootstrapTable = (typeof BOOTSTRAP_TABLES)[number];

/** Storage key prefixes; care_shifts keeps its original keys so upgraded devices stay marked. */
const KEY_PREFIX: Record<BootstrapTable, string> = {
  care_shifts: 'kedeia.careShifts',
  time_entries: 'kedeia.timeEntries',
  visits: 'kedeia.visits',
  pantry_items: 'kedeia.pantryItems',
};

const lastSyncedKey = (table: BootstrapTable, userId: string, elderlyId: string) =>
  `${KEY_PREFIX[table]}.lastSyncedAt:${userId}:${elderlyId}`;

const bootstrapKey = (table: BootstrapTable) => `${KEY_PREFIX[table]}.bootstrapped`;

export async function loadTableLastSyncedAt(
  table: BootstrapTable,
  userId: string,
  elderlyId: string,
): Promise<number | null> {
  const value = await database.localStorage.get<number>(lastSyncedKey(table, userId, elderlyId));
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function saveTableLastSyncedAt(
  table: BootstrapTable,
  userId: string,
  elderlyId: string,
  syncedAt: number,
): Promise<void> {
  await database.localStorage.set(lastSyncedKey(table, userId, elderlyId), syncedAt);
}

export async function hasBootstrappedTable(table: BootstrapTable): Promise<boolean> {
  return (await database.localStorage.get<boolean>(bootstrapKey(table))) === true;
}

/** Marks the table as received after a successful sync that included it. */
export async function markTableBootstrapped(table: BootstrapTable): Promise<void> {
  await database.localStorage.set(bootstrapKey(table), true);
}

export async function markTableSyncedForScope(
  table: BootstrapTable,
  userId: string,
  elderlyIds: readonly string[],
  syncedAt: number = Date.now(),
): Promise<void> {
  await Promise.all(
    elderlyIds.map((elderlyId) => saveTableLastSyncedAt(table, userId, elderlyId, syncedAt)),
  );
  await markTableBootstrapped(table);
}
