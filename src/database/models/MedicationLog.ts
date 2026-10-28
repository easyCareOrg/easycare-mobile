import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import type { MedicationLogStatus } from '@/domain/emar';

export class MedicationLog extends Model {
  static table = 'medication_logs';

  @field('prescription_id') declare prescriptionId: string;
  @field('caregiver_id') declare caregiverId: string;
  @date('scheduled_time') declare scheduledTime: Date;
  @date('administered_at') declare administeredAt: Date | null;
  @field('status') declare status: MedicationLogStatus;
  @field('exception_reason') declare exceptionReason: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
