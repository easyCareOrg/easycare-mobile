/**
 * Shared types and labels for handover extraction drafts (no Watermelon deps).
 */

export type HandoverExtractionType = 'TASK' | 'INCIDENT' | 'MEDICATION_LOG' | 'VITAL_SIGN' | 'NOTE';

export type HandoverExtractionStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'DISMISSED' | 'DUPLICATE';

export const EXTRACTION_TYPE_LABELS: Record<HandoverExtractionType, string> = {
  TASK: 'Tarea',
  INCIDENT: 'Incidencia',
  MEDICATION_LOG: 'Toma de medicación',
  VITAL_SIGN: 'Signo vital',
  NOTE: 'Nota',
};

export const EXTRACTION_STATUS_LABELS: Record<HandoverExtractionStatus, string> = {
  PENDING_REVIEW: 'Pendiente',
  CONFIRMED: 'Confirmado',
  DISMISSED: 'Descartado',
  DUPLICATE: 'Ya registrado',
};

/** MVP types that can be confirmed into real entities. */
export const CONFIRMABLE_EXTRACTION_TYPES: ReadonlySet<HandoverExtractionType> = new Set([
  'TASK',
  'INCIDENT',
  'MEDICATION_LOG',
  'VITAL_SIGN',
]);

export type TaskPayload = {
  dailyTaskId: string;
  title?: string;
  notes?: string;
};

export type IncidentPayload = {
  type: string;
  severity: string;
  description: string;
  occurredAt?: string;
  requiresMedicalAttention?: boolean;
};

export type MedicationLogPayload = {
  prescriptionId: string;
  medicationName?: string;
  scheduledTime: number;
  outcome: 'ADMINISTERED' | 'OMITTED' | 'REFUSED';
  reason?: string;
};

export type VitalSignPayload = {
  vitalType: string;
  valuePrimary: number;
  valueSecondary?: number;
  unit: string;
  measuredAt?: string;
};

export function parsePayload<T extends Record<string, unknown>>(raw: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return {} as T;
  }
}
