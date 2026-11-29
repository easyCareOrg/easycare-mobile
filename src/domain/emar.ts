/**
 * Reglas del eMAR sin dependencias de WatermelonDB ni React.
 *
 * Herramienta solo administrativa: calcula las horas de toma a partir de la pauta que introdujo
 * el Responsable y registra lo que hace el cuidador. Nunca propone ni modifica dosis.
 */

import { t } from '@/i18n/core';
import { CARE_TIME_ZONE, zonedWallTimeToEpoch } from './madridTime';

/** Mismos valores que `MedicationLogStatus` en easycare-backend. "Pendiente" no se persiste. */
export type MedicationLogStatus = 'ADMINISTERED' | 'NOT_ADMINISTERED';

export type DoseOutcome = 'ADMINISTERED' | 'OMITTED' | 'REFUSED';

export type DoseStatus = 'PENDING' | DoseOutcome;

export const DOSE_STATUS_LABELS: Record<DoseStatus, string> = {
  get PENDING() {
    return t('medication:doseStatus.pending');
  },
  get ADMINISTERED() {
    return t('medication:doseStatus.administered');
  },
  get OMITTED() {
    return t('medication:doseStatus.omitted');
  },
  get REFUSED() {
    return t('medication:doseStatus.refused');
  },
};

const MAX_REASON_LENGTH = 500;

// El backend solo distingue administrada / no administrada, así que el tipo de excepción viaja
// como prefijo del motivo y lo leen igual la web y el móvil.
const REASON_PREFIX: Record<Exclude<DoseOutcome, 'ADMINISTERED'>, string> = {
  OMITTED: 'Omitido: ',
  REFUSED: 'Rechazado: ',
};

export type PrescriptionSchedule = {
  /** "HH:mm" o "HH:mm:ss" */
  intakeTime: string;
  frequencyHours: number;
  /** "yyyy-MM-dd" */
  startDate: string;
  /** "yyyy-MM-dd", incluida; null = sin fin. */
  endDate: string | null;
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dateParts(date: string): [number, number, number] | null {
  const match = ISO_DATE.exec(date);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function dayNumber([year, month, day]: [number, number, number]): number {
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

function scheduledOffsetsOn(schedule: PrescriptionSchedule, date: string): number[] {
  const start = dateParts(schedule.startDate);
  const target = dateParts(date);
  const [hours, minutes] = schedule.intakeTime.split(':').map(Number);
  const frequencyMinutes = Math.round(schedule.frequencyHours * 60);
  if (!start || !target || Number.isNaN(hours) || Number.isNaN(minutes) || frequencyMinutes <= 0) {
    return [];
  }
  if (date < schedule.startDate || (schedule.endDate && date > schedule.endDate)) {
    return [];
  }

  const anchorMinutes = hours * 60 + minutes;
  const dayStartMinutes = (dayNumber(target) - dayNumber(start)) * 24 * 60;
  const dayEndMinutes = dayStartMinutes + 24 * 60;

  const firstStep = Math.max(0, Math.ceil((dayStartMinutes - anchorMinutes) / frequencyMinutes));
  const offsets: number[] = [];
  for (
    let offset = anchorMinutes + firstStep * frequencyMinutes;
    offset < dayEndMinutes;
    offset += frequencyMinutes
  ) {
    offsets.push(offset);
  }
  return offsets;
}

/**
 * Horas previstas (epoch ms, zona local del dispositivo) de las tomas de la pauta en `date`.
 * Conserva la semántica previa para pantallas que dependen del día civil local.
 */
export function scheduledTimesOn(schedule: PrescriptionSchedule, date: string): number[] {
  const start = dateParts(schedule.startDate);
  if (!start) {
    return [];
  }
  return scheduledOffsetsOn(schedule, date).map((offset) =>
    new Date(start[0], start[1] - 1, start[2], 0, offset).getTime(),
  );
}

/**
 * Misma aritmética de pauta que `scheduledTimesOn`, pero el epoch es la pared civil
 * Europe/Madrid (paridad con el backend aunque el dispositivo esté en GMT).
 */
export function scheduledTimesOnMadrid(schedule: PrescriptionSchedule, date: string): number[] {
  const start = dateParts(schedule.startDate);
  const target = dateParts(date);
  if (!start || !target) {
    return [];
  }
  const dayStartMinutes = (dayNumber(target) - dayNumber(start)) * 24 * 60;
  const epochs: number[] = [];
  const seen = new Set<number>();
  for (const offset of scheduledOffsetsOn(schedule, date)) {
    const minuteOfDay = offset - dayStartMinutes;
    const epoch = zonedWallTimeToEpoch(
      target[0],
      target[1],
      target[2],
      Math.floor(minuteOfDay / 60),
      minuteOfDay % 60,
      CARE_TIME_ZONE,
    );
    if (seen.has(epoch)) {
      continue;
    }
    seen.add(epoch);
    epochs.push(epoch);
  }
  return epochs;
}

export function statusFromLog(
  log: { status: string; exceptionReason: string | null } | null,
): DoseStatus {
  if (!log) {
    return 'PENDING';
  }
  if (log.status === 'ADMINISTERED') {
    return 'ADMINISTERED';
  }
  return log.exceptionReason?.startsWith(REASON_PREFIX.REFUSED) ? 'REFUSED' : 'OMITTED';
}

/** Motivo sin el prefijo del tipo de excepción, para mostrarlo en pantalla. */
export function displayReason(reason: string | null): string | null {
  if (!reason) {
    return null;
  }
  for (const prefix of Object.values(REASON_PREFIX)) {
    if (reason.startsWith(prefix)) {
      return reason.slice(prefix.length);
    }
  }
  return reason;
}

export function encodeReason(outcome: DoseOutcome, reason: string): string | null {
  return outcome === 'ADMINISTERED' ? null : `${REASON_PREFIX[outcome]}${reason.trim()}`;
}

export function validateReason(outcome: DoseOutcome, reason: string): string | null {
  if (outcome === 'ADMINISTERED') {
    return null;
  }
  const text = reason.trim();
  if (text.length === 0) {
    return outcome === 'OMITTED'
      ? t('medication:validation.reasonOmittedRequired')
      : t('medication:validation.reasonRefusedRequired');
  }
  if (text.length > MAX_REASON_LENGTH) {
    return t('medication:validation.reasonTooLong', { max: MAX_REASON_LENGTH });
  }
  return null;
}

export function logStatusFor(outcome: DoseOutcome): MedicationLogStatus {
  return outcome === 'ADMINISTERED' ? 'ADMINISTERED' : 'NOT_ADMINISTERED';
}
