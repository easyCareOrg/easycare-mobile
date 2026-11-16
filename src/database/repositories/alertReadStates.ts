import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import type { AlertReadState } from '../models';
import { newUuid } from '../ids';
import { writeLocal } from '../localWrites';

/**
 * Device-only read flags (never pushed — see PUSH_EXCLUDED_TABLES).
 * Convention: missing row => unread; existing row with is_read=true => read.
 * Unread is modeled by deleting the row so we avoid flaky boolean updates.
 */
export async function setAlertRead(alertId: string, isRead: boolean): Promise<void> {
  await setAlertsRead([alertId], isRead);
}

/** Marks many alerts read/unread in one local write. */
export async function setAlertsRead(alertIds: string[], isRead: boolean): Promise<void> {
  const uniqueIds = [...new Set(alertIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return;
  }

  await writeLocal(async () => {
    const existing = await database
      .get<AlertReadState>('alert_read_states')
      .query(Q.where('alert_id', Q.oneOf(uniqueIds)))
      .fetch();
    const byAlertId = new Map(existing.map((row) => [row.alertId, row]));
    const collection = database.get<AlertReadState>('alert_read_states');
    const now = Date.now();
    const ops = [];

    for (const alertId of uniqueIds) {
      const row = byAlertId.get(alertId);
      if (isRead) {
        if (row) {
          if (row.isRead) {
            continue;
          }
          ops.push(
            row.prepareUpdate((record) => {
              record.isRead = true;
              record.updatedAt = now;
              record._raw._status = 'synced';
              record._raw._changed = '';
            }),
          );
        } else {
          ops.push(
            collection.prepareCreateFromDirtyRaw({
              id: newUuid(),
              alert_id: alertId,
              is_read: true,
              updated_at: now,
              _status: 'synced',
              _changed: '',
            }),
          );
        }
      } else if (row) {
        ops.push(row.prepareDestroyPermanently());
      }
    }

    if (ops.length > 0) {
      await database.batch(...ops);
    }
  });
}
