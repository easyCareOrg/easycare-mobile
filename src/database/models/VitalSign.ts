import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class VitalSign extends Model {
  static table = 'vital_signs';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('type') declare type: string;
  @field('value_primary') declare valuePrimary: number;
  @field('value_secondary') declare valueSecondary: number | null;
  @field('unit') declare unit: string;
  @date('measured_at') declare measuredAt: Date;
  @field('custom_vital_type_id') declare customVitalTypeId: string | null;
  @field('custom_name') declare customName: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
