import { Model } from '@nozbe/watermelondb';
import type { Associations } from '@nozbe/watermelondb/Model';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import {
  ruleFromColumns,
  toIsoDate,
  type RecurrenceRule,
  type RoutineRecurrence,
} from '@/domain/recurrence';

export class Routine extends Model {
  static table = 'routines';

  static associations: Associations = {
    daily_tasks: { type: 'has_many', foreignKey: 'routine_id' },
  };

  @field('elderly_id') declare elderlyId: string;
  @field('title') declare title: string;
  @field('description') declare description: string | null;
  @field('recurrence') declare recurrence: RoutineRecurrence;
  @field('scheduled_time') declare scheduledTime: string | null;
  @field('is_critical') declare isCritical: boolean;
  /** CUSTOM: "yyyy-MM-dd,yyyy-MM-dd". */
  @field('specific_dates') declare specificDates: string | null;
  /** WEEKLY: ISO weekdays "1,3,5" (1 = Monday). */
  @field('week_days') declare weekDays: string | null;
  /** MONTHLY: 1-31, null when `isEndOfMonth`. */
  @field('month_day') declare monthDay: number | null;
  @field('is_end_of_month') declare isEndOfMonth: boolean | null;
  @field('start_date') declare startDate: string | null;
  @field('end_date') declare endDate: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  /** Recurrence rule, with defaults for data older routines lack. */
  get rule(): RecurrenceRule {
    return ruleFromColumns(
      {
        recurrence: this.recurrence,
        specificDates: this.specificDates,
        weekDays: this.weekDays,
        monthDay: this.monthDay,
        isEndOfMonth: this.isEndOfMonth,
        startDate: this.startDate,
        endDate: this.endDate,
      },
      toIsoDate(this.createdAt),
    );
  }
}
