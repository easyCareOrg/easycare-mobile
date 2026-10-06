import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class HandoverAudio extends Model {
  static table = 'handover_audios';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('audio_url') declare audioUrl: string;
  @field('transcription_text') declare transcriptionText: string | null;
  @field('extracted_tags') declare extractedTags: string | null;
  @date('recorded_at') declare recordedAt: Date;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
