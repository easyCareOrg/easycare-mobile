import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

/**
 * Lifecycle of a prescription scan image:
 * - PENDING: Captured locally, waiting to upload
 * - UPLOADING: Multipart upload in progress
 * - UPLOADED: On server storage, waiting for AI
 * - PROCESSING / EXTRACTING: Server AI pipeline
 * - COMPLETED: Extraction finished (may still be UNREADABLE)
 * - ERROR: Upload or server processing failed
 */
export type PrescriptionScanProcessingStatus =
  'PENDING' | 'UPLOADING' | 'UPLOADED' | 'PROCESSING' | 'EXTRACTING' | 'COMPLETED' | 'ERROR';

export type PrescriptionScanUrlType = 'LOCAL' | 'REMOTE';

export type PrescriptionScanFailureCode = 'UNREADABLE' | 'GROQ_ERROR';

export class PrescriptionScan extends Model {
  static table = 'prescription_scans';

  @field('elderly_id') declare elderlyId: string;
  @field('coordinator_id') declare coordinatorId: string;
  @field('image_url') declare imageUrl: string;
  /** Device-only cache path; never authoritative on the server. */
  @field('local_image_path') declare localImagePath: string | null;
  @field('url_type') declare urlType: PrescriptionScanUrlType;
  @field('processing_status') declare processingStatus: PrescriptionScanProcessingStatus;
  @field('failure_code') declare failureCode: PrescriptionScanFailureCode | null;
  @field('failure_message') declare failureMessage: string | null;
  @date('scanned_at') declare scannedAt: Date;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  get isLocalUrl(): boolean {
    if (this.urlType === 'LOCAL' || this.urlType === 'REMOTE') {
      return this.urlType === 'LOCAL';
    }
    return this.imageUrl?.startsWith('file://') ?? false;
  }
}
