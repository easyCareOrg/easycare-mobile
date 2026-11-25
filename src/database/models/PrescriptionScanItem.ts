import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type PrescriptionScanItemStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'DISMISSED' | 'DUPLICATE';

export class PrescriptionScanItem extends Model {
  static table = 'prescription_scan_items';

  @field('prescription_scan_id') declare prescriptionScanId: string;
  @field('elderly_id') declare elderlyId: string;
  @field('status') declare status: PrescriptionScanItemStatus;
  @field('payload_json') declare payloadJson: string;
  @field('matched_medication_id') declare matchedMedicationId: string | null;
  @field('matched_prescription_id') declare matchedPrescriptionId: string | null;
  @field('duplicate_of_id') declare duplicateOfId: string | null;
  @field('confidence') declare confidence: number | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  get payload(): Record<string, unknown> {
    try {
      return JSON.parse(this.payloadJson) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
}
