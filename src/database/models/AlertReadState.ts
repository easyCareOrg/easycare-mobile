import { Model } from '@nozbe/watermelondb';
import { field } from '@nozbe/watermelondb/decorators';

/** Device-only read/unread flag for care alerts (never synced). */
export class AlertReadState extends Model {
  static table = 'alert_read_states';

  @field('alert_id') declare alertId: string;
  @field('is_read') declare isRead: boolean;
  @field('updated_at') declare updatedAt: number;
}
