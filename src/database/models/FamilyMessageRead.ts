import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class FamilyMessageRead extends Model {
  static table = 'family_message_reads';

  @field('message_id') declare messageId: string;
  @field('user_id') declare userId: string;
  @field('elderly_id') declare elderlyId: string;
  @date('read_at') declare readAt: Date;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
