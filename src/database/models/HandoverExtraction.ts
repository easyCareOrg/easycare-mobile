import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type HandoverExtractionType = 'TASK' | 'INCIDENT' | 'MEDICATION_LOG' | 'VITAL_SIGN' | 'NOTE';

export type HandoverExtractionStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'DISMISSED' | 'DUPLICATE';

export class HandoverExtraction extends Model {
  static table = 'handover_extractions';

  @field('handover_audio_id') declare handoverAudioId: string;
  @field('elderly_id') declare elderlyId: string;
  @field('type') declare type: HandoverExtractionType;
  @field('status') declare status: HandoverExtractionStatus;
  @field('payload_json') declare payloadJson: string;
  @field('matched_entity_id') declare matchedEntityId: string | null;
  @field('duplicate_of_id') declare duplicateOfId: string | null;
  @field('source_excerpt') declare sourceExcerpt: string | null;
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
