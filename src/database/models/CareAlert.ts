import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export type CareAlertType =
  | 'INCIDENT'
  | 'DOSE_OMITTED'
  | 'DOSE_REFUSED'
  | 'DOSE_OVERDUE'
  | 'TASK_CRITICAL_SKIPPED'
  | 'TASK_CRITICAL_INCOMPLETE';

export type CareAlertPriority = 'CRITICAL' | 'WARNING';

export class CareAlert extends Model {
  static table = 'care_alerts';

  @field('elderly_id') declare elderlyId: string;
  @field('type') declare type: CareAlertType;
  @field('priority') declare priority: CareAlertPriority;
  @field('title') declare title: string;
  @field('body') declare body: string;
  @field('reason') declare reason: string | null;
  @field('caregiver_id') declare caregiverId: string | null;
  @field('caregiver_display_name') declare caregiverDisplayName: string | null;
  @date('event_at') declare eventAt: Date;
  @date('received_at') declare receivedAt: Date;
  @field('connectivity_uncertain') declare connectivityUncertain: boolean;
  @field('source_table') declare sourceTable: string | null;
  @field('source_id') declare sourceId: string | null;
  @field('dedupe_key') declare dedupeKey: string;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
