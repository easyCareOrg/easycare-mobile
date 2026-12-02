import { Q } from '@nozbe/watermelondb';
import { Directory, File, Paths } from 'expo-file-system';
import { INCIDENT_SEVERITIES, INCIDENT_TYPES } from '@/components/screens/logbook/types';
import { database } from '@/database';
import { newUuid } from '@/database/ids';
import type { DailyTask } from '@/database/models/DailyTask';
import type { Elderly } from '@/database/models/Elderly';
import type { Incident } from '@/database/models/Incident';
import type { Medication } from '@/database/models/Medication';
import type { MedicationLog } from '@/database/models/MedicationLog';
import type { Prescription } from '@/database/models/Prescription';
import type { Routine } from '@/database/models/Routine';
import type { VitalSign } from '@/database/models/VitalSign';
import { displayReason, scheduledTimesOn, statusFromLog } from '@/domain/emar';
import { t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { occursOn } from '@/domain/recurrence';
import {
  buildWeeklyReport,
  daysInRange,
  rangeBounds,
  weekRange,
  type DoseRecord,
  type IncidentRecord,
  type Severity,
  type TaskOutcome,
  type WeeklyLabels,
  type WeeklyReport,
} from '@/domain/weeklyReport';

/**
 * Informes guardados solo en este dispositivo: no se sincronizan ni se envían al servidor.
 * Se leen y escriben como JSON en el directorio de documentos de la app.
 */
export type StoredWeeklyReport = {
  id: string;
  elderlyId: string;
  elderlyName: string;
  generatedAt: number;
  report: WeeklyReport;
};

export function buildWeeklyLabels(): WeeklyLabels {
  return {
    severity: Object.fromEntries(
      INCIDENT_SEVERITIES.map((severity) => [severity.key, severity.label]),
    ) as Record<Severity, string>,
    incidentType: Object.fromEntries(INCIDENT_TYPES.map((type) => [type.key, type.label])),
    locale: getDateBcp47Tag(),
    summary: {
      noTasks: t('weeklyReport:summary.noTasks'),
      tasks: (completed, scheduled) => t('weeklyReport:summary.tasks', { completed, scheduled }),
      noDoses: t('weeklyReport:summary.noDoses'),
      medication: (administered, scheduled) =>
        t('weeklyReport:summary.medication', { administered, scheduled }),
      noIncidents: t('weeklyReport:summary.noIncidents'),
      incidents: (total, breakdown) => t('weeklyReport:summary.incidents', { total, breakdown }),
      highlight: (severity, type, date) =>
        t('weeklyReport:summary.highlight', { severity, type, date }),
      medicalAttention: t('weeklyReport:summary.medicalAttention'),
    },
  };
}

/**
 * Calcula el informe de los últimos 7 días (hoy excluido) con los datos locales de WatermelonDB.
 * Solo lee: no escribe en la base de datos, así que no necesita conexión.
 */
export async function generateWeeklyReport(
  elderlyId: string,
  today: string,
): Promise<WeeklyReport> {
  const range = weekRange(today);
  const [fromMs, toMs] = rangeBounds(range);
  const days = daysInRange(range);

  const [routines, tasks, prescriptions, medications, logs, vitals, incidents] = await Promise.all([
    database.get<Routine>('routines').query(Q.where('elderly_id', elderlyId)).fetch(),
    database
      .get<DailyTask>('daily_tasks')
      .query(
        Q.where('elderly_id', elderlyId),
        Q.where('scheduled_date', Q.gte(range.from)),
        Q.where('scheduled_date', Q.lte(range.to)),
      )
      .fetch(),
    database.get<Prescription>('prescriptions').query(Q.where('elderly_id', elderlyId)).fetch(),
    database.get<Medication>('medications').query(Q.where('elderly_id', elderlyId)).fetch(),
    // medication_logs no tiene elderly_id: se acota por fecha y luego por las pautas del anciano.
    database
      .get<MedicationLog>('medication_logs')
      .query(Q.where('scheduled_time', Q.gte(fromMs)), Q.where('scheduled_time', Q.lt(toMs)))
      .fetch(),
    database
      .get<VitalSign>('vital_signs')
      .query(
        Q.where('elderly_id', elderlyId),
        Q.where('measured_at', Q.gte(fromMs)),
        Q.where('measured_at', Q.lt(toMs)),
      )
      .fetch(),
    database
      .get<Incident>('incidents')
      .query(
        Q.where('elderly_id', elderlyId),
        Q.where('occurred_at', Q.gte(fromMs)),
        Q.where('occurred_at', Q.lt(toMs)),
      )
      .fetch(),
  ]);

  // Tareas programadas: las de rutinas que tocan cada día, exista o no su daily_task, más las
  // tareas sueltas cuya rutina ya no genera esa ocurrencia (o fue borrada).
  const taskByOccurrence = new Map<string, DailyTask>();
  for (const task of tasks) {
    const key = `${task.routineId}:${task.scheduledDate}`;
    if (task.routineId && !taskByOccurrence.has(key)) {
      taskByOccurrence.set(key, task);
    }
  }
  const matchedTaskIds = new Set<string>();
  const taskOutcomes: TaskOutcome[] = [];
  for (const routine of routines) {
    for (const day of days) {
      if (!occursOn(routine.rule, day)) {
        continue;
      }
      const task = taskByOccurrence.get(`${routine.id}:${day}`);
      if (task) {
        matchedTaskIds.add(task.id);
      }
      taskOutcomes.push(task ? task.status : 'PENDING');
    }
  }
  for (const task of tasks) {
    if (!matchedTaskIds.has(task.id)) {
      taskOutcomes.push(task.status);
    }
  }

  // Tomas: las de cada pauta en el rango cruzadas con sus registros. Un registro cuya hora ya
  // no encaja con la pauta se cuenta igualmente, para no perderlo.
  const medicationById = new Map(medications.map((medication) => [medication.id, medication]));
  const prescriptionById = new Map(
    prescriptions.map((prescription) => [prescription.id, prescription]),
  );
  const logByDose = new Map<string, MedicationLog>();
  for (const log of logs) {
    if (prescriptionById.has(log.prescriptionId)) {
      logByDose.set(`${log.prescriptionId}:${log.scheduledTime.getTime()}`, log);
    }
  }

  const toDose = (
    prescription: Prescription,
    scheduledTime: number,
    log: MedicationLog | null,
  ): DoseRecord => ({
    medicationName:
      medicationById.get(prescription.medicationId)?.name ?? t('weeklyReport:medicationFallback'),
    doseLabel: `${prescription.doseAmount} ${prescription.doseUnit}`,
    scheduledTime,
    outcome: statusFromLog(log),
    reason: log ? displayReason(log.exceptionReason) : null,
  });

  const doses: DoseRecord[] = [];
  for (const prescription of prescriptions) {
    for (const day of days) {
      for (const time of scheduledTimesOn(prescription, day)) {
        const key = `${prescription.id}:${time}`;
        doses.push(toDose(prescription, time, logByDose.get(key) ?? null));
        logByDose.delete(key);
      }
    }
  }
  for (const log of logByDose.values()) {
    const prescription = prescriptionById.get(log.prescriptionId);
    if (prescription) {
      doses.push(toDose(prescription, log.scheduledTime.getTime(), log));
    }
  }

  return buildWeeklyReport(
    {
      range,
      taskOutcomes,
      doses,
      readings: vitals.map((vital) => ({
        type: vital.type,
        unit: vital.unit,
        primary: vital.valuePrimary,
        secondary: vital.valueSecondary ?? null,
        ...(vital.type === 'CUSTOM'
          ? {
              customVitalTypeId: vital.customVitalTypeId ?? null,
              customName: vital.customName ?? null,
            }
          : {}),
      })),
      incidents: incidents.map((incident): IncidentRecord => ({
        id: incident.id,
        type: incident.type,
        severity: incident.severity as Severity,
        description: incident.description,
        occurredAt: incident.occurredAt.getTime(),
        requiresMedicalAttention: incident.requiresMedicalAttention,
      })),
    },
    buildWeeklyLabels(),
  );
}

/** Calcula el informe y lo guarda en este dispositivo. */
export async function createWeeklyReport(
  elderlyId: string,
  today: string,
): Promise<StoredWeeklyReport> {
  const [report, elderly] = await Promise.all([
    generateWeeklyReport(elderlyId, today),
    database.get<Elderly>('elderlies').find(elderlyId),
  ]);
  const record: StoredWeeklyReport = {
    id: newUuid(),
    elderlyId,
    elderlyName: `${elderly.firstName} ${elderly.lastName}`,
    generatedAt: Date.now(),
    report,
  };
  saveStoredReport(record);
  return record;
}

function reportsDirectory(): Directory {
  return new Directory(Paths.document, 'weekly-reports');
}

function saveStoredReport(record: StoredWeeklyReport): void {
  const directory = reportsDirectory();
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  new File(directory, `${record.id}.json`).write(JSON.stringify(record));
}

/** Informes guardados del anciano, del más reciente al más antiguo. */
export async function listWeeklyReports(elderlyId: string): Promise<StoredWeeklyReport[]> {
  const directory = reportsDirectory();
  if (!directory.exists) {
    return [];
  }

  const files = directory.list().filter((entry): entry is File => entry instanceof File);
  const records = await Promise.all(
    files.map(async (file) => {
      try {
        return JSON.parse(await file.text()) as StoredWeeklyReport;
      } catch {
        return null;
      }
    }),
  );

  return records
    .filter(
      (record): record is StoredWeeklyReport => record !== null && record.elderlyId === elderlyId,
    )
    .sort((a, b) => b.generatedAt - a.generatedAt);
}
