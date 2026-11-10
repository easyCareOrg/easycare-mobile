/**
 * Reglas del eMAR sin dependencias de WatermelonDB ni React.
 *
 * Herramienta solo administrativa: calcula las horas de toma a partir de la pauta que introdujo
 * el Responsable y registra lo que hace el cuidador. Nunca propone ni modifica dosis.
 */

/** Mismos valores que `MedicationLogStatus` en easycare-backend. "Pendiente" no se persiste. */
export type MedicationLogStatus = 'ADMINISTERED' | 'NOT_ADMINISTERED';

export type DoseOutcome = 'ADMINISTERED' | 'OMITTED' | 'REFUSED';

export type DoseStatus = 'PENDING' | DoseOutcome;

export const DOSE_STATUS_LABELS: Record<DoseStatus, string> = {
  PENDING: 'Pendiente',
  ADMINISTERED: 'Tomado',
  OMITTED: 'Omitido',
  REFUSED: 'Rechazado',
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

/**
 * Horas previstas (epoch ms, hora local) de las tomas de la pauta en `date`. Se cuentan desde la
 * fecha de inicio a la hora de toma, cada `frequencyHours` horas de reloj, de modo que un cambio
 * de horario no desplaza las tomas.
 */
export function scheduledTimesOn(schedule: PrescriptionSchedule, date: string): number[] {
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
  const times: number[] = [];
  for (
    let offset = anchorMinutes + firstStep * frequencyMinutes;
    offset < dayEndMinutes;
    offset += frequencyMinutes
  ) {
    times.push(new Date(start[0], start[1] - 1, start[2], 0, offset).getTime());
  }
  return times;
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
      ? 'Escribe el motivo por el que se ha omitido la toma.'
      : 'Escribe el motivo por el que se ha rechazado la toma.';
  }
  if (text.length > MAX_REASON_LENGTH) {
    return `El motivo no puede superar los ${MAX_REASON_LENGTH} caracteres.`;
  }
  return null;
}

export function logStatusFor(outcome: DoseOutcome): MedicationLogStatus {
  return outcome === 'ADMINISTERED' ? 'ADMINISTERED' : 'NOT_ADMINISTERED';
}
