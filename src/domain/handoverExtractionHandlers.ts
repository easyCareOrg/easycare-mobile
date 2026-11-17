import type { HandoverExtractionType } from './handoverExtraction';
import { CONFIRMABLE_EXTRACTION_TYPES } from './handoverExtraction';

/**
 * Mobile-side registry mirrors backend ExtractionType handlers.
 * Add a confirmable type here when wiring a new extraction kind in the UI.
 */
export type ExtractionConfirmSupport = {
  type: HandoverExtractionType;
  confirmable: boolean;
  labelKey: string;
};

const HANDLERS: ExtractionConfirmSupport[] = [
  { type: 'TASK', confirmable: true, labelKey: 'TASK' },
  { type: 'INCIDENT', confirmable: true, labelKey: 'INCIDENT' },
  { type: 'MEDICATION_LOG', confirmable: true, labelKey: 'MEDICATION_LOG' },
  { type: 'VITAL_SIGN', confirmable: true, labelKey: 'VITAL_SIGN' },
  { type: 'NOTE', confirmable: false, labelKey: 'NOTE' },
];

export function isConfirmableExtractionType(type: HandoverExtractionType): boolean {
  return CONFIRMABLE_EXTRACTION_TYPES.has(type);
}

export function listExtractionHandlers(): ExtractionConfirmSupport[] {
  return HANDLERS;
}
