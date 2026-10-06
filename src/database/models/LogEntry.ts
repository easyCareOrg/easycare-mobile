import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class LogEntry extends Model {
  static table = 'log_entries';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('category') declare category: string;
  @field('notes') declare notes: string | null;
  @field('raw_audio_transcript') declare rawAudioTranscript: string | null;
  @date('recorded_at') declare recordedAt: Date;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
