import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type CareVisitModality = 'HOME' | 'EXTERNAL';
export type CareVisitCompanionType = 'FAMILY' | 'ON_DUTY_CAREGIVER';

/**
 * Shared care visit calendar row. Adult-mayor pull may omit logistic fields
 * (end_time, modality, location, companion_type, preparation_notes); those stay null locally.
 */
export class CareVisit extends Model {
  static table = 'care_visits';

  @field('elderly_id') declare elderlyId: string;
  @field('visit_date') declare visitDate: string;
  @field('start_time') declare startTime: string;
  @field('end_time') declare endTime: string | null;
  @field('title') declare title: string;
  @field('professional_name') declare professionalName: string | null;
  @field('specialty') declare specialty: string | null;
  @field('modality') declare modality: CareVisitModality | null;
  @field('location') declare location: string | null;
  @field('companion_type') declare companionType: CareVisitCompanionType | null;
  @field('preparation_notes') declare preparationNotes: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
