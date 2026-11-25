import { isIsoDate } from '@/domain/recurrence';
import { isValidTime } from '@/utils/time';
import type { MedicationFormat } from '@/constants/medication';
import { FORMAT_OPTIONS } from '@/constants/medication';

export type MedicationDraft = {
  name: string;
  activeIngredient: string;
  format: MedicationFormat;
};

export type PrescriptionDraft = {
  medicationId: string | null;
  /** Cantidad y unidad en un solo texto, por ejemplo "10 mg". */
  dose: string;
  frequencyHours: string;
  /** "HH:mm" */
  intakeTime: string;
  /** "yyyy-MM-dd" */
  startDate: string | null;
  /** "yyyy-MM-dd"; null = sin fecha de fin. */
  endDate: string | null;
  instructions: string;
};

export type FormErrors<T> = Partial<Record<keyof T, string>>;

const MAX_NAME_LENGTH = 150;
const MAX_UNIT_LENGTH = 30;
const MAX_INSTRUCTIONS_LENGTH = 500;
const MAX_FREQUENCY_HOURS = 168;

/** Cantidad (coma o punto decimal, hasta 7 enteros y 3 decimales) seguida de la unidad. */
const DOSE_PATTERN = /^(\d{1,7}(?:[.,]\d{1,3})?)\s*(\S.*)$/;

export function parseDose(text: string): { amount: number; unit: string } | null {
  const match = DOSE_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  return { amount: Number(match[1].replace(',', '.')), unit: match[2].trim() };
}

export function formatDoseText(amount: number, unit: string): string {
  return `${String(amount).replace('.', ',')} ${unit}`;
}

export function validateMedication(draft: MedicationDraft): FormErrors<MedicationDraft> {
  const errors: FormErrors<MedicationDraft> = {};
  const name = draft.name.trim();
  if (name.length === 0) {
    errors.name = 'Escribe el nombre comercial del medicamento.';
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`;
  }
  if (draft.activeIngredient.trim().length > MAX_NAME_LENGTH) {
    errors.activeIngredient = `El principio activo no puede superar los ${MAX_NAME_LENGTH} caracteres.`;
  }
  if (!FORMAT_OPTIONS.includes(draft.format)) {
    errors.format = 'Elige el formato del medicamento.';
  }
  return errors;
}

export function validatePrescription(draft: PrescriptionDraft): FormErrors<PrescriptionDraft> {
  const errors: FormErrors<PrescriptionDraft> = {};

  if (!draft.medicationId) {
    errors.medicationId = 'Elige un medicamento.';
  }

  const dose = draft.dose.trim();
  const parsed = parseDose(dose);
  if (dose.length === 0) {
    errors.dose = 'Escribe la dosis a administrar, por ejemplo 10 mg.';
  } else if (/^-|^0+([.,]0*)?(\s|$)/.test(dose)) {
    errors.dose = 'La dosis debe ser mayor que cero.';
  } else if (!parsed) {
    errors.dose =
      'La dosis debe llevar un número y su unidad, por ejemplo 10 mg o 0,5 comprimidos.';
  } else if (parsed.amount <= 0) {
    errors.dose = 'La dosis debe ser mayor que cero.';
  } else if (parsed.unit.length > MAX_UNIT_LENGTH) {
    errors.dose = `La unidad no puede superar los ${MAX_UNIT_LENGTH} caracteres.`;
  }

  const frequency = draft.frequencyHours.trim();
  if (frequency.length === 0) {
    errors.frequencyHours = 'Elige cada cuántas horas se toma.';
  } else if (!/^\d+$/.test(frequency) || Number(frequency) < 1) {
    errors.frequencyHours = 'La frecuencia debe ser un número entero de horas, mayor que cero.';
  } else if (Number(frequency) > MAX_FREQUENCY_HOURS) {
    errors.frequencyHours = `La frecuencia no puede superar las ${MAX_FREQUENCY_HOURS} horas.`;
  }

  if (!isValidTime(draft.intakeTime)) {
    errors.intakeTime = 'La hora de toma no es válida.';
  }

  if (!draft.startDate || !isIsoDate(draft.startDate)) {
    errors.startDate = 'La fecha de inicio no es válida.';
  }

  if (draft.endDate) {
    if (!isIsoDate(draft.endDate)) {
      errors.endDate = 'La fecha de fin no es válida.';
    } else if (draft.startDate && draft.endDate < draft.startDate) {
      errors.endDate = 'La fecha de fin no puede ser anterior al inicio.';
    }
  }

  if (draft.instructions.trim().length > MAX_INSTRUCTIONS_LENGTH) {
    errors.instructions = `Las instrucciones no pueden superar los ${MAX_INSTRUCTIONS_LENGTH} caracteres.`;
  }

  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}
