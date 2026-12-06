import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import type { TimeEntryStatus } from '@/domain/timeEntries';

/** Caregiver clock-in/out entry tied to an elderly care circle. Never deleted from client. */
export class TimeEntry extends Model {
  static table = 'time_entries';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('clock_in_at') declare clockInAt: number;
  @field('clock_out_at') declare clockOutAt: number | null;
  @field('status') declare status: TimeEntryStatus;
  @field('correction_reason') declare correctionReason: string | null;
  @field('corrected_at') declare correctedAt: number | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
