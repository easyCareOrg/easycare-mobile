import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class CaregiverAssignment extends Model {
  static table = 'caregiver_assignments';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('status') declare status: string;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
