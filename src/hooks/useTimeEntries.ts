import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { Q } from '@nozbe/watermelondb';
import type { TimeEntryView } from '@/domain/timeEntries';
import { database } from '@/database';
import type { CareMembership, TimeEntry, User } from '@/database/models';
import { toTimeEntryView } from '@/database/repositories/timeEntries';
import { onDatabaseSynced } from '@/database/sync';
import { loadTableLastSyncedAt } from '@/database/tableSyncMeta';

const TIME_ENTRY_COLUMNS = [
  'elderly_id',
  'caregiver_id',
  'clock_in_at',
  'clock_out_at',
  'status',
  'correction_reason',
  'corrected_at',
];

export type CircleCaregiverOption = {
  id: string;
  fullName: string;
  isActiveCaregiver: boolean;
};

export function useLiveClock(active: boolean): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const tick = () => setNowMs(Date.now());
    tick();
    const interval = setInterval(tick, 1000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        tick();
      }
    });
    return () => {
      clearInterval(interval);
      appSub.remove();
    };
  }, [active]);

  return nowMs;
}

export function useActiveOpenTimeEntry(userId: string | null): {
  openEntry: TimeEntryView | null;
  isLoading: boolean;
} {
  const [state, setState] = useState<{
    userId: string;
    records: TimeEntry[];
    syncTick: number;
  } | null>(null);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    return onDatabaseSynced(() => {
      setSyncTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    if (!userId) {
      return undefined;
    }
    const subscription = database
      .get<TimeEntry>('time_entries')
      .query(Q.where('caregiver_id', userId), Q.where('status', 'OPEN'))
      .observeWithColumns(TIME_ENTRY_COLUMNS)
      .subscribe({
        next: (records) => {
          setState({ userId, records, syncTick });
        },
        error: (err) => {
          console.warn('[timeEntries] Error observing open entry:', err);
          setState({ userId, records: [], syncTick });
        },
      });
    return () => subscription.unsubscribe();
  }, [userId, syncTick]);

  const openEntry = useMemo(() => {
    if (!userId || !state || state.userId !== userId || state.records.length === 0) {
      return null;
    }
    // Deterministically pick the most recent if two ever appeared temporarily pre-sync.
    const sorted = [...state.records].sort((a, b) => b.clockInAt - a.clockInAt);
    return toTimeEntryView(sorted[0]);
  }, [userId, state]);

  return {
    openEntry,
    isLoading: Boolean(userId && (!state || state.userId !== userId)),
  };
}

export function useMyTimeEntries(
  userId: string | null,
  allowedElderlyIds: readonly string[],
): {
  entries: TimeEntryView[];
  isLoading: boolean;
} {
  const idsKey = useMemo(() => allowedElderlyIds.join(','), [allowedElderlyIds]);
  const [state, setState] = useState<{
    key: string;
    records: TimeEntry[];
  } | null>(null);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    return onDatabaseSynced(() => {
      setSyncTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    if (!userId || allowedElderlyIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<TimeEntry>('time_entries')
      .query(
        Q.where('caregiver_id', userId),
        Q.where('elderly_id', Q.oneOf([...allowedElderlyIds])),
        Q.sortBy('clock_in_at', Q.desc),
      )
      .observeWithColumns(TIME_ENTRY_COLUMNS)
      .subscribe({
        next: (records) => {
          setState({ key: `${userId}:${idsKey}:${syncTick}`, records });
        },
        error: (err) => {
          console.warn('[timeEntries] Error observing my entries:', err);
          setState({ key: `${userId}:${idsKey}:${syncTick}`, records: [] });
        },
      });
    return () => subscription.unsubscribe();
  }, [userId, idsKey, allowedElderlyIds, syncTick]);

  const expectedKey = userId && allowedElderlyIds.length > 0 ? `${userId}:${idsKey}` : null;
  const entries = useMemo(() => {
    if (!expectedKey || !state || !state.key.startsWith(`${expectedKey}:`)) {
      return [];
    }
    return state.records.map(toTimeEntryView);
  }, [expectedKey, state]);

  return {
    entries,
    isLoading: Boolean(expectedKey && (!state || !state.key.startsWith(`${expectedKey}:`))),
  };
}

export function useCircleTimeEntries(
  elderlyId: string | null,
  userId: string | null,
  enabled: boolean,
): {
  entries: TimeEntryView[];
  caregivers: CircleCaregiverOption[];
  caregiverNameById: ReadonlyMap<string, string>;
  lastSyncedAt: number | null;
  isLoading: boolean;
} {
  const [entryState, setEntryState] = useState<{
    elderlyId: string;
    records: TimeEntry[];
  } | null>(null);
  const [memberships, setMemberships] = useState<CareMembership[]>([]);
  const [usersState, setUsersState] = useState<{ key: string; records: User[] } | null>(null);
  const [lastSyncedState, setLastSyncedState] = useState<{
    key: string;
    value: number | null;
  } | null>(null);
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    return onDatabaseSynced(() => {
      setSyncTick((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    if (!elderlyId || !enabled) {
      return undefined;
    }
    const subEntries = database
      .get<TimeEntry>('time_entries')
      .query(Q.where('elderly_id', elderlyId), Q.sortBy('clock_in_at', Q.desc))
      .observeWithColumns(TIME_ENTRY_COLUMNS)
      .subscribe({
        next: (records) => setEntryState({ elderlyId, records }),
        error: () => setEntryState({ elderlyId, records: [] }),
      });

    const subMemberships = database
      .get<CareMembership>('care_memberships')
      .query(Q.where('elderly_id', elderlyId))
      .observeWithColumns(['user_id', 'roles', 'status'])
      .subscribe({
        next: setMemberships,
        error: () => setMemberships([]),
      });

    return () => {
      subEntries.unsubscribe();
      subMemberships.unsubscribe();
    };
  }, [elderlyId, enabled, syncTick]);

  const syncedKey = elderlyId && userId && enabled ? `${userId}:${elderlyId}:${syncTick}` : null;

  useEffect(() => {
    if (!syncedKey || !elderlyId || !userId || !enabled) {
      return undefined;
    }
    let cancelled = false;
    void loadTableLastSyncedAt('time_entries', userId, elderlyId)
      .then((value) => {
        if (!cancelled) {
          setLastSyncedState({ key: syncedKey, value });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [syncedKey, elderlyId, userId, enabled]);

  const relevantUserIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of memberships) {
      if (m.parsedRoles.includes('CAREGIVER')) {
        ids.add(m.userId);
      }
    }
    if (entryState?.elderlyId === elderlyId) {
      for (const entry of entryState.records) {
        ids.add(entry.caregiverId);
      }
    }
    return [...ids];
  }, [memberships, entryState, elderlyId]);

  const userIdsKey = useMemo(() => relevantUserIds.join(','), [relevantUserIds]);
  const activeUsersKey = enabled && relevantUserIds.length > 0 ? userIdsKey : null;

  useEffect(() => {
    if (!activeUsersKey) {
      return undefined;
    }
    const sub = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(relevantUserIds)))
      .observeWithColumns(['first_name', 'last_name'])
      .subscribe({
        next: (records) => setUsersState({ key: activeUsersKey, records }),
        error: () => setUsersState({ key: activeUsersKey, records: [] }),
      });
    return () => sub.unsubscribe();
  }, [activeUsersKey, relevantUserIds]);

  const entries = useMemo(() => {
    if (!enabled || !elderlyId || entryState?.elderlyId !== elderlyId) {
      return [];
    }
    return entryState.records.map(toTimeEntryView);
  }, [enabled, elderlyId, entryState]);

  const caregiverNameById = useMemo(() => {
    const map = new Map<string, string>();
    const activeUsers =
      activeUsersKey && usersState?.key === activeUsersKey ? usersState.records : [];
    for (const user of activeUsers) {
      const fullName = `${user.firstName} ${user.lastName}`.trim();
      if (fullName) {
        map.set(user.id, fullName);
      }
    }
    return map;
  }, [activeUsersKey, usersState]);

  const lastSyncedAt =
    syncedKey && lastSyncedState?.key === syncedKey ? lastSyncedState.value : null;

  const caregivers = useMemo(() => {
    const activeIds = new Set<string>();
    for (const m of memberships) {
      if (m.status === 'ACTIVE' && m.parsedRoles.includes('CAREGIVER')) {
        activeIds.add(m.userId);
      }
    }
    const allIds = new Set<string>(relevantUserIds);
    return [...allIds]
      .map((id) => ({
        id,
        fullName: caregiverNameById.get(id) ?? id.slice(0, 8),
        isActiveCaregiver: activeIds.has(id),
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [memberships, relevantUserIds, caregiverNameById]);

  return {
    entries,
    caregivers,
    caregiverNameById,
    lastSyncedAt,
    isLoading: Boolean(enabled && elderlyId && entryState?.elderlyId !== elderlyId),
  };
}
