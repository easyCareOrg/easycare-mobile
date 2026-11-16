import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import type { Role } from '@/api/types';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { Elderly } from '@/database/models';

const ELDERLY_COLUMNS = [
  'first_name',
  'last_name',
  'birth_date',
  'blood_type',
  'allergies',
  'sip_number',
  'pathologies',
  'doctor_name',
  'doctor_phone',
];

export function useAvailableElderlies() {
  const {
    activeElderlyId,
    setActiveElderlyId,
    availableElderlyIds,
    memberships,
    isLoading: contextLoading,
  } = useActiveElderly();

  const idsKey = useMemo(() => availableElderlyIds.join(','), [availableElderlyIds]);
  const [loaded, setLoaded] = useState<{ key: string; records: Elderly[] } | null>(null);

  useEffect(() => {
    if (availableElderlyIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<Elderly>('elderlies')
      .query(Q.where('id', Q.oneOf(availableElderlyIds)), Q.sortBy('created_at', Q.asc))
      .observeWithColumns(ELDERLY_COLUMNS)
      .subscribe((records) => setLoaded({ key: idsKey, records }));
    return () => subscription.unsubscribe();
  }, [idsKey, availableElderlyIds]);

  const elderlies = useMemo(() => {
    if (availableElderlyIds.length === 0) {
      return [];
    }
    if (loaded?.key !== idsKey) {
      return [];
    }
    const order = new Map(availableElderlyIds.map((id, index) => [id, index]));
    return [...loaded.records].sort(
      (a, b) =>
        (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [availableElderlyIds, loaded, idsKey]);

  const activeElderly = useMemo(() => {
    if (!activeElderlyId) {
      return elderlies[0] ?? null;
    }
    return elderlies.find((item) => item.id === activeElderlyId) ?? elderlies[0] ?? null;
  }, [elderlies, activeElderlyId]);

  const rolesByElderlyId = useMemo(() => {
    const map = new Map<string, Role[]>();
    for (const membership of memberships) {
      map.set(membership.elderlyId, membership.roles);
    }
    return map;
  }, [memberships]);

  const isLoading = contextLoading || (availableElderlyIds.length > 0 && loaded?.key !== idsKey);

  return {
    elderlies,
    activeElderly,
    activeElderlyId,
    setActiveElderlyId,
    availableElderlyIds,
    rolesByElderlyId,
    isLoading,
  };
}
