import type { HandoverExtractionType } from './handoverExtraction';
import { CONFIRMABLE_EXTRACTION_TYPES } from './handoverExtraction';

export function isConfirmableExtractionType(type: HandoverExtractionType): boolean {
  return CONFIRMABLE_EXTRACTION_TYPES.has(type);
}
