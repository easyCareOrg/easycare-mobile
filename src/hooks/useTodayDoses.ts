import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import type { Elderly, Medication, MedicationLog, Prescription } from '@/database/models';
import { addDays } from '@/domain/recurrence';
import { scheduledTimesOn, statusFromLog, type DoseStatus } from '@/domain/emar';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';
import { useToday } from './useToday';

export type Dose = {
  key: string;
  prescription: Prescription;
  medication: Medication | null;
  /** Hora prevista, epoch ms. */
  scheduledTime: number;
  log: MedicationLog | null;
  status: DoseStatus;
};

export type TodayDosesState = {
  today: string;
  elderlies: Elderly[];
  /** Tomas de hoy por anciano, ordenadas por hora prevista. */
  dosesByElderly: Map<string, Dose[]>;
  isLoading: boolean;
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

function dayRange(today: string): [number, number] {
  const [year, month, day] = today.split('-').map(Number);
  const [nextYear, nextMonth, nextDay] = addDays(today, 1).split('-').map(Number);
  return [
    new Date(year, month - 1, day).getTime(),
    new Date(nextYear, nextMonth - 1, nextDay).getTime(),
  ];
}

/**
 * Tomas de hoy de los ancianos del usuario: las que salen de las pautas activas cruzadas con
 * sus registros. Las que no tienen registro quedan pendientes. Todo sale de la base local, así
 * que funciona sin conexión.
 */
export function useTodayDoses(): TodayDosesState {
  const scopeKey = useElderlyScopeKey();
  const { today } = useToday();
  const [elderlies, setElderlies] = useState<Loaded<Elderly> | null>(null);
  const [prescriptions, setPrescriptions] = useState<Loaded<Prescription> | null>(null);
  const [medications, setMedications] = useState<Loaded<Medication> | null>(null);
  const [logs, setLogs] = useState<Loaded<MedicationLog> | null>(null);

  const loadKey = scopeKey === null ? null : `${scopeKey}|${today}`;

  useEffect(() => {
    const elderlyIds = idsFromScopeKey(scopeKey);
    if (loadKey === null || elderlyIds.length === 0) {
      return undefined;
    }
    const [dayStart, dayEnd] = dayRange(today);
    const subscriptions = [
      database
        .get<Elderly>('elderlies')
        .query(Q.where('id', Q.oneOf(elderlyIds)), Q.sortBy('first_name', Q.asc))
        .observeWithColumns(['first_name', 'last_name', 'blood_type', 'allergies'])
        .subscribe((records) => setElderlies({ key: loadKey, records })),
      database
        .get<Prescription>('prescriptions')
        .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
        .observeWithColumns(PRESCRIPTION_COLUMNS)
        .subscribe((records) => setPrescriptions({ key: loadKey, records })),
      database
        .get<Medication>('medications')
        .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
        .observeWithColumns(['name', 'active_ingredient', 'format'])
        .subscribe((records) => setMedications({ key: loadKey, records })),
      // Los registros no llevan elderly_id: se acotan al día y luego a las pautas del usuario.
      database
        .get<MedicationLog>('medication_logs')
        .query(Q.where('scheduled_time', Q.gte(dayStart)), Q.where('scheduled_time', Q.lt(dayEnd)))
        .observeWithColumns(LOG_COLUMNS)
        .subscribe((records) => setLogs({ key: loadKey, records })),
    ];
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe());
  }, [scopeKey, today, loadKey]);

  const current = <T>(loaded: Loaded<T> | null) => (loaded?.key === loadKey ? loaded : null);
  const currentElderlies = current(elderlies);
  const currentPrescriptions = current(prescriptions);
  const currentMedications = current(medications);
  const currentLogs = current(logs);

  const dosesByElderly = useMemo(() => {
    const medicationById = new Map(
      (currentMedications?.records ?? []).map((medication) => [medication.id, medication]),
    );
    const prescriptionById = new Map(
      (currentPrescriptions?.records ?? []).map((prescription) => [prescription.id, prescription]),
    );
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
      scheduledTimesOn(prescription, today).map((time) => toDose(prescription, time)),
    );
    // Registros de hoy cuya hora ya no encaja con la pauta (p. ej. se editó después): se siguen
    // mostrando para no perder la trazabilidad.
    [...logByDose.values()].forEach((log) => {
      const prescription = prescriptionById.get(log.prescriptionId);
      if (prescription) {
        doses.push(toDose(prescription, log.scheduledTime.getTime()));
      }
    });

    const byElderly = new Map<string, Dose[]>();
    doses
      .sort((a, b) => a.scheduledTime - b.scheduledTime)
      .forEach((dose) => {
        const list = byElderly.get(dose.prescription.elderlyId) ?? [];
        list.push(dose);
        byElderly.set(dose.prescription.elderlyId, list);
      });
    return byElderly;
  }, [currentPrescriptions, currentMedications, currentLogs, today]);

  const hasElderly = idsFromScopeKey(scopeKey).length > 0;
  return {
    today,
    elderlies: hasElderly ? (currentElderlies?.records ?? []) : [],
    dosesByElderly: hasElderly ? dosesByElderly : new Map(),
    isLoading:
      scopeKey === null ||
      (hasElderly &&
        (currentElderlies === null ||
          currentPrescriptions === null ||
          currentMedications === null ||
          currentLogs === null)),
  };
}
