import type { MedicationFormat } from '@/constants/medication';
import { FORMAT_OPTIONS } from '@/constants/medication';
import { formatDoseText, type MedicationDraft, type PrescriptionDraft } from '@/domain/medication';
import { todayIso } from '@/domain/recurrence';
import { i18n, t } from '@/i18n/core';

export type PrescriptionScanProcessingStatus =
  'PENDING' | 'UPLOADING' | 'UPLOADED' | 'PROCESSING' | 'EXTRACTING' | 'COMPLETED' | 'ERROR';

/** Placeholder for fields the AI did not detect; follows the active language. */
export let NOT_DETECTED = t('medication:scan.notDetected');

i18n.on('languageChanged', () => {
  NOT_DETECTED = t('medication:scan.notDetected');
});

export type PrescriptionScanPayload = {
  name: string | null;
  activeIngredient: string | null;
  format: MedicationFormat | null;
  doseAmount: number | null;
  doseUnit: string | null;
  frequencyHours: number | null;
  intakeTime: string | null;
  startDate: string | null;
  endDate: string | null;
  instructions: string | null;
};

export const SCAN_STATUS_LABELS: Record<PrescriptionScanProcessingStatus, string> = {
  get PENDING() {
    return t('medication:scan.status.pending');
  },
  get UPLOADING() {
    return t('medication:scan.status.uploading');
  },
  get UPLOADED() {
    return t('medication:scan.status.uploaded');
  },
  get PROCESSING() {
    return t('medication:scan.status.processing');
  },
  get EXTRACTING() {
    return t('medication:scan.status.extracting');
  },
  get COMPLETED() {
    return t('medication:scan.status.completed');
  },
  get ERROR() {
    return t('medication:scan.status.error');
  },
};

export function statusRank(
  status: PrescriptionScanProcessingStatus | null | undefined,
  urlType: 'LOCAL' | 'REMOTE',
): number {
  if (!status) {
    return 0;
  }
  if (urlType === 'LOCAL') {
    switch (status) {
      case 'PENDING':
        return 0;
      case 'UPLOADING':
      case 'ERROR':
        return 1;
      case 'UPLOADED':
        return 2;
      case 'PROCESSING':
        return 3;
      case 'EXTRACTING':
        return 4;
      case 'COMPLETED':
        return 5;
    }
  }
  switch (status) {
    case 'PENDING':
      return 0;
    case 'UPLOADING':
      return 1;
    case 'UPLOADED':
      return 2;
    case 'PROCESSING':
      return 3;
    case 'EXTRACTING':
      return 4;
    case 'COMPLETED':
    case 'ERROR':
      return 5;
  }
}

function asNullableString(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function asNullableNumber(value: unknown): number | null {
  if (value == null || value === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function asNullableFormat(value: unknown): MedicationFormat | null {
  const text = asNullableString(value);
  if (!text) {
    return null;
  }
  return FORMAT_OPTIONS.includes(text as MedicationFormat) ? (text as MedicationFormat) : null;
}

export function parsePrescriptionScanPayload(
  raw: string | Record<string, unknown> | null | undefined,
): PrescriptionScanPayload {
  let obj: Record<string, unknown> = {};
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw;
  }

  return {
    name: asNullableString(obj.name),
    activeIngredient: asNullableString(obj.activeIngredient),
    format: asNullableFormat(obj.format),
    doseAmount: asNullableNumber(obj.doseAmount),
    doseUnit: asNullableString(obj.doseUnit),
    frequencyHours: asNullableNumber(obj.frequencyHours),
    intakeTime: asNullableString(obj.intakeTime),
    startDate: asNullableString(obj.startDate),
    endDate: asNullableString(obj.endDate),
    instructions: asNullableString(obj.instructions),
  };
}

export function displayDetected(value: string | number | null | undefined): string {
  if (value == null || (typeof value === 'string' && value.trim().length === 0)) {
    return t('medication:scan.notDetected');
  }
  return String(value);
}

export function payloadToMedicationDraft(payload: PrescriptionScanPayload): MedicationDraft {
  return {
    name: payload.name ?? '',
    activeIngredient: payload.activeIngredient ?? '',
    format: payload.format ?? 'PILL',
  };
}

export function payloadToPrescriptionDraft(
  payload: PrescriptionScanPayload,
  medicationId: string | null,
): PrescriptionDraft {
  const dose =
    payload.doseAmount != null && payload.doseUnit
      ? formatDoseText(payload.doseAmount, payload.doseUnit)
      : '';
  return {
    medicationId,
    dose,
    frequencyHours: payload.frequencyHours != null ? String(payload.frequencyHours) : '',
    intakeTime: payload.intakeTime ?? '',
    startDate: payload.startDate ?? todayIso(),
    endDate: payload.endDate,
    instructions: payload.instructions ?? '',
  };
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export type ActivePrescriptionMatchInput = {
  medicationName: string;
  doseAmount: number;
  doseUnit: string;
  frequencyHours: number;
};

/**
 * Offline UI helper: same medication name + dose + frequency as an active prescription.
 */
export function isDuplicateActivePrescription(
  localPrescriptions: ActivePrescriptionMatchInput[],
  draft: ActivePrescriptionMatchInput,
): boolean {
  const targetName = normalizeName(draft.medicationName);
  const targetUnit = draft.doseUnit.trim().toLowerCase();
  return localPrescriptions.some(
    (p) =>
      normalizeName(p.medicationName) === targetName &&
      p.doseAmount === draft.doseAmount &&
      p.doseUnit.trim().toLowerCase() === targetUnit &&
      p.frequencyHours === draft.frequencyHours,
  );
}

export type PrescriptionScanDrainCandidate = {
  urlType: 'LOCAL' | 'REMOTE';
  processingStatus: PrescriptionScanProcessingStatus;
  failureCode: string | null;
};

/** Rows the upload worker should process when online. */
export function isPrescriptionScanDrainCandidate(row: PrescriptionScanDrainCandidate): boolean {
  if (
    row.urlType === 'LOCAL' &&
    (row.processingStatus === 'PENDING' ||
      row.processingStatus === 'UPLOADING' ||
      row.processingStatus === 'ERROR')
  ) {
    return true;
  }
  return (
    row.urlType === 'REMOTE' && row.processingStatus === 'ERROR' && row.failureCode === 'GROQ_ERROR'
  );
}

/** Online gate + candidate filter used by the drain worker. */
export function filterPrescriptionScansForDrain<T extends PrescriptionScanDrainCandidate>(
  rows: T[],
  online: boolean,
): T[] {
  if (!online) {
    return [];
  }
  return rows.filter(isPrescriptionScanDrainCandidate);
}
