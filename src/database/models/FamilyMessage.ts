import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type FamilyMessageContentType = 'text' | 'image';
export type FamilyMessageMediaUrlType = 'LOCAL' | 'REMOTE';

export class FamilyMessage extends Model {
  static table = 'family_messages';

  @field('elderly_id') declare elderlyId: string;
  @field('sender_id') declare senderId: string;
  @field('body') declare body: string;
  @field('content_type') declare contentType: FamilyMessageContentType;
  @field('media_url') declare mediaUrl: string | null;
  @field('media_url_type') declare mediaUrlType: FamilyMessageMediaUrlType | null;
  @field('local_media_path') declare localMediaPath: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
