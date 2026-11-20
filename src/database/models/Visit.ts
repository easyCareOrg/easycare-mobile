import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import type { VisitModality } from '@/domain/visits';

/** External appointment or home visit by a professional. Coordinators write; the circle reads. */
export class Visit extends Model {
  static table = 'visits';

  @field('elderly_id') declare elderlyId: string;
  @field('title') declare title: string;
  @field('professional') declare professional: string | null;
  @field('modality') declare modality: VisitModality;
  /** "yyyy-MM-dd", civil date. */
  @field('visit_date') declare visitDate: string;
  /** "HH:mm" */
  @field('start_time') declare startTime: string;
  /** "HH:mm", strictly after start (same day). */
  @field('end_time') declare endTime: string;
  /** Always "Domicilio habitual" for HOME visits. */
  @field('location') declare location: string;
  /** Circle member (family or caregiver) who accompanies or receives the professional. */
  @field('attendee_id') declare attendeeId: string;
  @field('notes') declare notes: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
