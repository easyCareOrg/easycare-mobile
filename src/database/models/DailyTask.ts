import { Model, type Relation } from '@nozbe/watermelondb';
import type { Associations } from '@nozbe/watermelondb/Model';
import { date, field, readonly, relation } from '@nozbe/watermelondb/decorators';
import type { TaskStatus } from '@/domain/recurrence';
import type { Routine } from './Routine';

export class DailyTask extends Model {
  static table = 'daily_tasks';

  static associations: Associations = {
    routines: { type: 'belongs_to', key: 'routine_id' },
  };

  @field('elderly_id') declare elderlyId: string;
  @field('routine_id') declare routineId: string | null;
  @relation('routines', 'routine_id') declare routine: Relation<Routine>;
  @field('caregiver_id') declare caregiverId: string | null;
  /** Copy of the routine title, kept as history if the routine is deleted. */
  @field('title') declare title: string | null;
  @field('scheduled_date') declare scheduledDate: string;
  @field('status') declare status: TaskStatus;
  @date('completed_at') declare completedAt: Date | null;
  @field('notes') declare notes: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
