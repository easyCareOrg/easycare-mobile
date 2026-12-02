import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

/** Custom vital sign definition created by a caregiver for a specific elderly person. */
export class CustomVitalType extends Model {
  static table = 'custom_vital_types';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('name') declare name: string;
  @field('unit') declare unit: string;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
