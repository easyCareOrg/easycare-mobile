import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { CareMembership, Elderly, User } from '@/database/models';
import {
  buildEmergencyCard,
  type EmergencyCard,
  type EmergencyElderlyInput,
  type EmergencyMembershipInput,
  type EmergencyUserInput,
} from '@/domain/emergencyCard';
import { syncManager } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';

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
const CLOCK_TICK_MS = 60_000;

function toElderlyInput(record: Elderly): EmergencyElderlyInput {
  return {
    id: record.id,
    firstName: record.firstName,
    lastName: record.lastName,
    birthDate: record.birthDate,
    bloodType: record.bloodType,
    allergies: record.allergies,
    sipNumber: record.sipNumber,
    pathologies: record.pathologies,
    doctorName: record.doctorName,
    doctorPhone: record.doctorPhone,
  };
}

/**
 * Read-only emergency card of the active elderly person, from local data only (works offline).
 * Only users with CAREGIVER or FAMILY_COORDINATOR on that person may see it.
 */
export function useEmergencyCard(): {
  card: EmergencyCard | null;
  allowed: boolean;
  isLoading: boolean;
} {
  const { user } = useAuth();
  const {
    activeElderlyId,
    canCaregive,
    canCoordinate,
    isLoading: contextLoading,
  } = useActiveElderly();
  const { connection, lastSyncedAt } = useSyncStatus();
  const allowed = Boolean(activeElderlyId && (canCaregive || canCoordinate));
  const elderlyId = allowed ? activeElderlyId : null;

  const [lastSyncLoaded, setLastSyncLoaded] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [elderlyState, setElderlyState] = useState<{
    id: string;
    value: EmergencyElderlyInput | null;
  } | null>(null);
  const [membershipState, setMembershipState] = useState<{
    id: string;
    records: EmergencyMembershipInput[];
  } | null>(null);
  const [userState, setUserState] = useState<{ key: string; records: EmergencyUserInput[] } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void syncManager.whenLastSyncLoaded().then(() => {
      if (!cancelled) setLastSyncLoaded(true);
    });
    // Keeps "hoy" / "ayer" correct while the screen stays open.
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!elderlyId) return undefined;
    const subscription = database
      .get<Elderly>('elderlies')
      .query(Q.where('id', elderlyId))
      .observeWithColumns(ELDERLY_COLUMNS)
      .subscribe((records) => {
        setElderlyState({ id: elderlyId, value: records[0] ? toElderlyInput(records[0]) : null });
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  useEffect(() => {
    if (!elderlyId) return undefined;
    const subscription = database
      .get<CareMembership>('care_memberships')
      .query(Q.where('elderly_id', elderlyId))
      .observeWithColumns(['roles', 'status', 'user_id'])
      .subscribe((records) => {
        setMembershipState({
          id: elderlyId,
          records: records.map((record) => ({
            elderlyId: record.elderlyId,
            userId: record.userId,
            roles: record.roles,
            status: record.status,
          })),
        });
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  const memberships = useMemo(
    () => (membershipState && membershipState.id === elderlyId ? membershipState.records : []),
    [membershipState, elderlyId],
  );
  const userIds = useMemo(
    () => Array.from(new Set(memberships.map((membership) => membership.userId))).sort(),
    [memberships],
  );
  const userIdsKey = userIds.join(',');

  useEffect(() => {
    if (userIds.length === 0) return undefined;
    const subscription = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(userIds)))
      .observeWithColumns(['first_name', 'last_name', 'phone'])
      .subscribe((records) => {
        setUserState({
          key: userIdsKey,
          records: records.map((record) => ({
            id: record.id,
            firstName: record.firstName,
            lastName: record.lastName,
            phone: record.phone,
          })),
        });
      });
    return () => subscription.unsubscribe();
  }, [userIdsKey, userIds]);

  const users = useMemo(
    () => (userState && userState.key === userIdsKey ? userState.records : []),
    [userState, userIdsKey],
  );

  const elderlyLoaded = Boolean(elderlyId && elderlyState?.id === elderlyId);
  const isLoading =
    contextLoading ||
    !lastSyncLoaded ||
    (allowed &&
      (!elderlyLoaded ||
        membershipState?.id !== elderlyId ||
        (userIds.length > 0 && userState?.key !== userIdsKey)));

  const card = useMemo(() => {
    if (!allowed || !elderlyLoaded || !elderlyState) return null;
    return buildEmergencyCard({
      elderly: elderlyState.value,
      familyContacts: { memberships, users, viewerUserId: user?.userId ?? null },
      lastSyncedAt,
      connection,
      now,
    });
  }, [
    allowed,
    elderlyLoaded,
    elderlyState,
    memberships,
    users,
    user?.userId,
    lastSyncedAt,
    connection,
    now,
  ]);

  return { card, allowed, isLoading };
}
