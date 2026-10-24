import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class Prescription extends Model {
  static table = 'prescriptions';

  @field('elderly_id') declare elderlyId: string;
  @field('medication_id') declare medicationId: string;
  @field('dose_amount') declare doseAmount: number;
  @field('dose_unit') declare doseUnit: string;
  @field('frequency_hours') declare frequencyHours: number;
  @field('intake_time') declare intakeTime: string;
  @field('start_date') declare startDate: string;
  @field('end_date') declare endDate: string | null;
  @field('instructions') declare instructions: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
