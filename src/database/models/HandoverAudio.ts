import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

/**
 * Lifecycle status of a handover audio recording:
 * - PENDING: Recorded locally on device, waiting to be uploaded to the server
 * - UPLOADING: Currently uploading the audio file to the server
 * - UPLOADED: Uploaded to server storage, waiting for AI processing
 * - PROCESSING: Server is transcribing the audio
 * - EXTRACTING: Server is generating summary + structured drafts
 * - COMPLETED: Transcription and extraction finished
 * - ERROR: Upload or server processing failed
 */
export type AudioProcessingStatus =
  'PENDING' | 'UPLOADING' | 'UPLOADED' | 'PROCESSING' | 'EXTRACTING' | 'COMPLETED' | 'ERROR';

/** Indicates whether `audioUrl` points to a local device file (`file://`) or a remote server URL (`https://`). */
export type AudioUrlType = 'LOCAL' | 'REMOTE';

export class HandoverAudio extends Model {
  static table = 'handover_audios';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('audio_url') declare audioUrl: string;
  /** Device-only file cache for offline playback after upload. Not synced to the server. */
  @field('local_audio_path') declare localAudioPath: string | null;
  @field('url_type') declare urlType: AudioUrlType;
  @field('processing_status') declare processingStatus: AudioProcessingStatus;
  @field('transcription_text') declare transcriptionText: string | null;
  @field('summary_text') declare summaryText: string | null;
  @field('extracted_tags') declare extractedTags: string | null;
  @date('recorded_at') declare recordedAt: Date;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  get isLocalUrl(): boolean {
    if (this.urlType === 'LOCAL' || this.urlType === 'REMOTE') {
      return this.urlType === 'LOCAL';
    }
    return this.audioUrl?.startsWith('file://') ?? false;
  }
}
