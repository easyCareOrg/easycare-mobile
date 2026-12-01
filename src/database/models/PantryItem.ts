import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import type { PantryStatus } from '@/domain/pantry';

/** Product on the shared shopping list. Any active circle member reads and writes. */
export class PantryItem extends Model {
  static table = 'pantry_items';

  @field('elderly_id') declare elderlyId: string;
  @field('name') declare name: string;
  @field('quantity') declare quantity: number | null;
  @field('unit') declare unit: string | null;
  @field('brand') declare brand: string | null;
  @field('note') declare note: string | null;
  @field('status') declare status: PantryStatus;
  @field('added_by') declare addedBy: string;
  @field('bought_by') declare boughtBy: string | null;
  @field('bought_at') declare boughtAt: number | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
