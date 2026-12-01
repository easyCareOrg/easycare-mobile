import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type LogbookAttachmentEntryType = 'INCIDENT' | 'VITAL_SIGN';
export type LogbookAttachmentUrlType = 'LOCAL' | 'REMOTE';
export type LogbookAttachmentUploadStatus = 'PENDING' | 'UPLOADING' | 'UPLOADED' | 'ERROR';

export class LogbookAttachment extends Model {
  static table = 'logbook_attachments';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('entry_type') declare entryType: LogbookAttachmentEntryType;
  @field('entry_id') declare entryId: string;
  @field('file_name') declare fileName: string;
  @field('mime_type') declare mimeType: string;
  @field('file_size') declare fileSize: number;
  @field('file_url') declare fileUrl: string;
  @field('local_file_path') declare localFilePath: string | null;
  @field('url_type') declare urlType: LogbookAttachmentUrlType;
  @field('upload_status') declare uploadStatus: LogbookAttachmentUploadStatus;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
