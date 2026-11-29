import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type {
  CareMembership,
  Elderly,
  Incident,
  Medication,
  Prescription,
  User,
  VitalSign,
} from '@/database/models';
import {
  LAST_HOURS,
  buildEmergencyCard,
  type EmergencyCard,
  type EmergencyElderlyInput,
  type EmergencyIncidentInput,
  type EmergencyMedicationInput,
  type EmergencyMembershipInput,
  type EmergencyPrescriptionInput,
  type EmergencyUserInput,
  type EmergencyVitalSignInput,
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
const PRESCRIPTION_COLUMNS = [
  'medication_id',
  'dose_amount',
  'dose_unit',
  'frequency_hours',
  'intake_time',
  'start_date',
  'end_date',
];
const CLOCK_TICK_MS = 60_000;
/**
 * The logbook queries load a wider window than the card shows, fixed when they subscribe, so they
 * do not resubscribe every minute. The exact 24 h cut is done by `buildEmergencyCard` with `now`.
 */
const LOGBOOK_QUERY_WINDOW_MS = 2 * LAST_HOURS * 60 * 60 * 1000;

type Loaded<T> = { id: string; records: T[] };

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

function toPrescriptionInput(record: Prescription): EmergencyPrescriptionInput {
  return {
    id: record.id,
    medicationId: record.medicationId,
    doseAmount: record.doseAmount,
    doseUnit: record.doseUnit,
    frequencyHours: record.frequencyHours,
    intakeTime: record.intakeTime,
    startDate: record.startDate,
    endDate: record.endDate,
  };
}

function toVitalSignInput(record: VitalSign): EmergencyVitalSignInput {
  return {
    id: record.id,
    caregiverId: record.caregiverId,
    type: record.type,
    valuePrimary: record.valuePrimary,
    valueSecondary: record.valueSecondary,
    unit: record.unit,
    measuredAt: new Date(record.measuredAt).getTime(),
  };
}

function toIncidentInput(record: Incident): EmergencyIncidentInput {
  return {
    id: record.id,
    caregiverId: record.caregiverId,
    type: record.type,
    description: record.description,
    occurredAt: new Date(record.occurredAt).getTime(),
  };
}

function loadedFor<T>(state: Loaded<T> | null, id: string | null): T[] {
  return state && state.id === id ? state.records : [];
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
  const { i18n } = useTranslation();
  const language = i18n.language;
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
  const [membershipState, setMembershipState] = useState<Loaded<EmergencyMembershipInput> | null>(
    null,
  );
  const [prescriptionState, setPrescriptionState] =
    useState<Loaded<EmergencyPrescriptionInput> | null>(null);
  const [medicationState, setMedicationState] = useState<Loaded<EmergencyMedicationInput> | null>(
    null,
  );
  const [vitalState, setVitalState] = useState<Loaded<EmergencyVitalSignInput> | null>(null);
  const [incidentState, setIncidentState] = useState<Loaded<EmergencyIncidentInput> | null>(null);
  const [userState, setUserState] = useState<{ key: string; records: EmergencyUserInput[] } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void syncManager.whenLastSyncLoaded().then(() => {
      if (!cancelled) setLastSyncLoaded(true);
    });
    // Keeps "hoy" / "ayer" and the 24 h window correct while the screen stays open.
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

  useEffect(() => {
    if (!elderlyId) return undefined;
    const subscriptions = [
      database
        .get<Prescription>('prescriptions')
        .query(Q.where('elderly_id', elderlyId))
        .observeWithColumns(PRESCRIPTION_COLUMNS)
        .subscribe((records) => {
          setPrescriptionState({ id: elderlyId, records: records.map(toPrescriptionInput) });
        }),
      database
        .get<Medication>('medications')
        .query(Q.where('elderly_id', elderlyId))
        .observeWithColumns(['name', 'format'])
        .subscribe((records) => {
          setMedicationState({
            id: elderlyId,
            records: records.map((record) => ({
              id: record.id,
              name: record.name,
              format: record.format,
            })),
          });
        }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe());
  }, [elderlyId]);

  useEffect(() => {
    if (!elderlyId) return undefined;
    const since = Date.now() - LOGBOOK_QUERY_WINDOW_MS;
    const subscriptions = [
      database
        .get<VitalSign>('vital_signs')
        .query(Q.where('elderly_id', elderlyId), Q.where('measured_at', Q.gte(since)))
        .observeWithColumns(['type', 'value_primary', 'value_secondary', 'unit', 'measured_at'])
        .subscribe((records) => {
          setVitalState({ id: elderlyId, records: records.map(toVitalSignInput) });
          // A record just saved on this device is stamped after the last clock tick.
          setNow(new Date());
        }),
      database
        .get<Incident>('incidents')
        .query(Q.where('elderly_id', elderlyId), Q.where('occurred_at', Q.gte(since)))
        .observeWithColumns(['type', 'description', 'occurred_at'])
        .subscribe((records) => {
          setIncidentState({ id: elderlyId, records: records.map(toIncidentInput) });
          setNow(new Date());
        }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe());
  }, [elderlyId]);

  const memberships = useMemo(
    () => loadedFor(membershipState, elderlyId),
    [membershipState, elderlyId],
  );
  const prescriptions = useMemo(
    () => loadedFor(prescriptionState, elderlyId),
    [prescriptionState, elderlyId],
  );
  const medications = useMemo(
    () => loadedFor(medicationState, elderlyId),
    [medicationState, elderlyId],
  );
  const vitalSigns = useMemo(() => loadedFor(vitalState, elderlyId), [vitalState, elderlyId]);
  const incidents = useMemo(() => loadedFor(incidentState, elderlyId), [incidentState, elderlyId]);

  // Family contacts plus the authors of the logbook records.
  const userIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...memberships.map((membership) => membership.userId),
          ...vitalSigns.map((vital) => vital.caregiverId),
          ...incidents.map((incident) => incident.caregiverId),
        ]),
      )
        .filter(Boolean)
        .sort(),
    [memberships, vitalSigns, incidents],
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
        prescriptionState?.id !== elderlyId ||
        medicationState?.id !== elderlyId ||
        vitalState?.id !== elderlyId ||
        incidentState?.id !== elderlyId ||
        (userIds.length > 0 && userState?.key !== userIdsKey)));

  const card = useMemo(() => {
    // `language` is a dependency only: the card's labels are translated while it is built.
    void language;
    if (!allowed || !elderlyLoaded || !elderlyState) return null;
    return buildEmergencyCard({
      elderly: elderlyState.value,
      familyContacts: { memberships, users, viewerUserId: user?.userId ?? null },
      medication: { prescriptions, medications },
      logbook: { vitalSigns, incidents, users },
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
    prescriptions,
    medications,
    vitalSigns,
    incidents,
    lastSyncedAt,
    connection,
    now,
    language,
  ]);

  return { card, allowed, isLoading };
}
