import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import {
  ruleFromColumns,
  type CareShiftAssignmentType,
  type CareShiftRule,
} from '@/domain/careShifts';

export class CareShift extends Model {
  static table = 'care_shifts';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('assignment_type') declare assignmentType: CareShiftAssignmentType;
  @field('start_date') declare startDate: string;
  @field('end_date') declare endDate: string | null;
  /** WEEKLY: ISO weekdays "1,3,5" (1 = Monday). ONCE: null. */
  @field('week_days') declare weekDays: string | null;
  @field('start_time') declare startTime: string;
  @field('end_time') declare endTime: string;
  @field('notes') declare notes: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  get rule(): CareShiftRule {
    return ruleFromColumns({
      assignmentType: this.assignmentType,
      startDate: this.startDate,
      endDate: this.endDate,
      weekDays: this.weekDays,
      startTime: this.startTime,
      endTime: this.endTime,
    });
  }
}
