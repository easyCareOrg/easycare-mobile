import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class Medication extends Model {
  static table = 'medications';

  @field('elderly_id') declare elderlyId: string;
  @field('name') declare name: string;
  @field('active_ingredient') declare activeIngredient: string | null;
  @field('format') declare format: string;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
