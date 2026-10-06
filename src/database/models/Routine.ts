import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class Routine extends Model {
  static table = 'routines';

  @field('elderly_id') declare elderlyId: string;
  @field('title') declare title: string;
  @field('description') declare description: string | null;
  @field('recurrence') declare recurrence: string;
  @field('scheduled_time') declare scheduledTime: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
