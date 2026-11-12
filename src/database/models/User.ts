import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class User extends Model {
  static table = 'users';

  @field('first_name') declare firstName: string;
  @field('last_name') declare lastName: string;
  @field('email') declare email: string;
  @field('role') declare role: string;
  @field('phone') declare phone: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
