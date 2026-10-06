import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class DailyTask extends Model {
  static table = 'daily_tasks';

  @field('elderly_id') declare elderlyId: string;
  @field('routine_id') declare routineId: string | null;
  @field('caregiver_id') declare caregiverId: string | null;
  @field('scheduled_date') declare scheduledDate: string;
  @field('status') declare status: string;
  @date('completed_at') declare completedAt: Date | null;
  @field('notes') declare notes: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
