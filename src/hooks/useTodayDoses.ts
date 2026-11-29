import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import type { Elderly, Medication, MedicationLog, Prescription } from '@/database/models';
import { scheduledTimesOnMadrid, statusFromLog, type DoseStatus } from '@/domain/emar';
import { madridDayRange, madridIsoDateFromEpoch } from '@/domain/madridTime';
import { todayIso } from '@/domain/recurrence';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';
import { useToday } from './useToday';

export type Dose = {
  key: string;
  prescription: Prescription;
  medication: Medication | null;
  /** Hora prevista, epoch ms (Europe/Madrid). */
  scheduledTime: number;
  log: MedicationLog | null;
  status: DoseStatus;
};

export type TodayDosesState = {
  /** Civil day used for the module (device local calendar day label). */
  today: string;
  /** Europe/Madrid civil day used for slot calculation. */
  madridToday: string;
  elderlies: Elderly[];
  dosesByElderly: Map<string, Dose[]>;
  isLoading: boolean;
  error: string | null;
  retry: () => void;
};

const PRESCRIPTION_COLUMNS = [
  'medication_id',
  'dose_amount',
  'dose_unit',
  'frequency_hours',
  'intake_time',
  'start_date',
  'end_date',
  'instructions',
];
const LOG_COLUMNS = ['status', 'administered_at', 'exception_reason', 'scheduled_time'];

type Loaded<T> = { key: string; records: T[] };
type KeyedError = { key: string };

/** Stable Madrid civil-day calculator for useToday (no Date.now during render). */
function madridCivilDay(epochMs: number): string {
  return madridIsoDateFromEpoch(epochMs) || todayIso();
}

/**
 * Tomas del día (Europe/Madrid). Si se pasa `elderlyId`, no hay fallback a otra ficha.
 * Compartido por cuidador y adulto mayor.
 */
export function useTodayDoses(elderlyId?: string | null): TodayDosesState {
  const { user } = useAuth();
  const userId = user?.userId ?? null;
  const { t } = useTranslation('medication');
  const scopeKey = useElderlyScopeKey();
  const { today, civilDay: madridToday } = useToday({ computeCivilDay: madridCivilDay });
  const [elderlies, setElderlies] = useState<Loaded<Elderly> | null>(null);
  const [prescriptions, setPrescriptions] = useState<Loaded<Prescription> | null>(null);
  const [medications, setMedications] = useState<Loaded<Medication> | null>(null);
  const [logs, setLogs] = useState<Loaded<MedicationLog> | null>(null);
  const [error, setError] = useState<KeyedError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const explicitElderlyId = elderlyId === undefined ? undefined : elderlyId;
  const scopedIds = useMemo(() => {
    const fromScope = idsFromScopeKey(scopeKey);
    if (explicitElderlyId === undefined) {
      return fromScope;
    }
    if (!explicitElderlyId) {
      return [];
    }
    return fromScope.includes(explicitElderlyId) ? [explicitElderlyId] : [];
  }, [scopeKey, explicitElderlyId]);

  const loadKey =
    scopeKey === null || !userId
      ? null
      : explicitElderlyId !== undefined
        ? `${userId}|${explicitElderlyId ?? ''}|${madridToday}|doses|${retryToken}`
        : `${userId}|${scopeKey}|${madridToday}|doses|${retryToken}`;

  useEffect(() => {
    if (loadKey === null || scopedIds.length === 0) {
      return undefined;
    }
    const [dayStart, dayEnd] = madridDayRange(madridToday);
    const onError = () => setError({ key: loadKey });
    const subscriptions = [
      database
        .get<Elderly>('elderlies')
        .query(Q.where('id', Q.oneOf(scopedIds)), Q.sortBy('first_name', Q.asc))
        .observeWithColumns(['first_name', 'last_name', 'blood_type', 'allergies'])
        .subscribe((records) => setElderlies({ key: loadKey, records }), onError),
      database
        .get<Prescription>('prescriptions')
        .query(Q.where('elderly_id', Q.oneOf(scopedIds)))
        .observeWithColumns(PRESCRIPTION_COLUMNS)
        .subscribe((records) => setPrescriptions({ key: loadKey, records }), onError),
      database
        .get<Medication>('medications')
        .query(Q.where('elderly_id', Q.oneOf(scopedIds)))
        .observeWithColumns(['name', 'active_ingredient', 'format'])
        .subscribe((records) => setMedications({ key: loadKey, records }), onError),
      database
        .get<MedicationLog>('medication_logs')
        .query(Q.where('scheduled_time', Q.gte(dayStart)), Q.where('scheduled_time', Q.lt(dayEnd)))
        .observeWithColumns(LOG_COLUMNS)
        .subscribe((records) => setLogs({ key: loadKey, records }), onError),
    ];
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe());
  }, [scopedIds, madridToday, loadKey]);

  const current = <T>(loaded: Loaded<T> | null) => (loaded?.key === loadKey ? loaded : null);
  const currentElderlies = current(elderlies);
  const currentPrescriptions = current(prescriptions);
  const currentMedications = current(medications);
  const currentLogs = current(logs);
  const currentError = loadKey !== null && error?.key === loadKey ? t('errors.loadFailed') : null;

  const dosesByElderly = useMemo(() => {
    const medicationById = new Map(
      (currentMedications?.records ?? []).map((medication) => [medication.id, medication]),
    );
    const prescriptionById = new Map(
      (currentPrescriptions?.records ?? []).map((prescription) => [prescription.id, prescription]),
    );
    const allowedElderly = new Set(scopedIds);
    const logByDose = new Map(
      (currentLogs?.records ?? [])
        .filter((log) => prescriptionById.has(log.prescriptionId))
        .map((log) => [`${log.prescriptionId}:${log.scheduledTime.getTime()}`, log]),
    );

    const toDose = (prescription: Prescription, scheduledTime: number): Dose => {
      const key = `${prescription.id}:${scheduledTime}`;
      const log = logByDose.get(key) ?? null;
      logByDose.delete(key);
      return {
        key,
        prescription,
        medication: medicationById.get(prescription.medicationId) ?? null,
        scheduledTime,
        log,
        status: statusFromLog(log),
      };
    };

    const doses = (currentPrescriptions?.records ?? []).flatMap((prescription) =>
      scheduledTimesOnMadrid(prescription, madridToday).map((time) => toDose(prescription, time)),
    );
    [...logByDose.values()].forEach((log) => {
      const prescription = prescriptionById.get(log.prescriptionId);
      if (prescription && allowedElderly.has(prescription.elderlyId)) {
        doses.push(toDose(prescription, log.scheduledTime.getTime()));
      }
    });

    const byElderly = new Map<string, Dose[]>();
    doses
      .sort((a, b) => a.scheduledTime - b.scheduledTime)
      .forEach((dose) => {
        if (!allowedElderly.has(dose.prescription.elderlyId)) {
          return;
        }
        const list = byElderly.get(dose.prescription.elderlyId) ?? [];
        list.push(dose);
        byElderly.set(dose.prescription.elderlyId, list);
      });
    return byElderly;
  }, [currentPrescriptions, currentMedications, currentLogs, madridToday, scopedIds]);

  const hasElderly = scopedIds.length > 0;
  const waitingScope = scopeKey === null || !userId;
  return {
    today,
    madridToday,
    elderlies: hasElderly ? (currentElderlies?.records ?? []) : [],
    dosesByElderly: hasElderly ? dosesByElderly : new Map(),
    isLoading:
      waitingScope ||
      (hasElderly &&
        (currentElderlies === null ||
          currentPrescriptions === null ||
          currentMedications === null ||
          currentLogs === null)),
    error: hasElderly ? currentError : null,
    retry: () => setRetryToken((value) => value + 1),
  };
}
