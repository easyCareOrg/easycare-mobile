import { isIsoDate } from '@/domain/recurrence';
import { isValidTime } from '@/utils/time';
import type { MedicationFormat } from '@/constants/medication';
import { FORMAT_OPTIONS } from '@/constants/medication';
import { t } from '@/i18n/core';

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
    errors.name = t('medication:validation.nameRequired');
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = t('medication:validation.nameTooLong', { max: MAX_NAME_LENGTH });
  }
  if (draft.activeIngredient.trim().length > MAX_NAME_LENGTH) {
    errors.activeIngredient = t('medication:validation.activeIngredientTooLong', {
      max: MAX_NAME_LENGTH,
    });
  }
  if (!FORMAT_OPTIONS.includes(draft.format)) {
    errors.format = t('medication:validation.formatRequired');
  }
  return errors;
}

export function validatePrescription(draft: PrescriptionDraft): FormErrors<PrescriptionDraft> {
  const errors: FormErrors<PrescriptionDraft> = {};

  if (!draft.medicationId) {
    errors.medicationId = t('medication:validation.medicationRequired');
  }

  const dose = draft.dose.trim();
  const parsed = parseDose(dose);
  if (dose.length === 0) {
    errors.dose = t('medication:validation.doseRequired');
  } else if (/^-|^0+([.,]0*)?(\s|$)/.test(dose)) {
    errors.dose = t('medication:validation.dosePositive');
  } else if (!parsed) {
    errors.dose = t('medication:validation.doseFormat');
  } else if (parsed.amount <= 0) {
    errors.dose = t('medication:validation.dosePositive');
  } else if (parsed.unit.length > MAX_UNIT_LENGTH) {
    errors.dose = t('medication:validation.unitTooLong', { max: MAX_UNIT_LENGTH });
  }

  const frequency = draft.frequencyHours.trim();
  if (frequency.length === 0) {
    errors.frequencyHours = t('medication:validation.frequencyRequired');
  } else if (!/^\d+$/.test(frequency) || Number(frequency) < 1) {
    errors.frequencyHours = t('medication:validation.frequencyInteger');
  } else if (Number(frequency) > MAX_FREQUENCY_HOURS) {
    errors.frequencyHours = t('medication:validation.frequencyTooHigh', {
      max: MAX_FREQUENCY_HOURS,
    });
  }

  if (!isValidTime(draft.intakeTime)) {
    errors.intakeTime = t('medication:validation.intakeTimeInvalid');
  }

  if (!draft.startDate || !isIsoDate(draft.startDate)) {
    errors.startDate = t('medication:validation.startDateInvalid');
  }

  if (draft.endDate) {
    if (!isIsoDate(draft.endDate)) {
      errors.endDate = t('medication:validation.endDateInvalid');
    } else if (draft.startDate && draft.endDate < draft.startDate) {
      errors.endDate = t('medication:validation.endDateBeforeStart');
    }
  }

  if (draft.instructions.trim().length > MAX_INSTRUCTIONS_LENGTH) {
    errors.instructions = t('medication:validation.instructionsTooLong', {
      max: MAX_INSTRUCTIONS_LENGTH,
    });
  }

  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}
