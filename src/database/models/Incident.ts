import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class Incident extends Model {
  static table = 'incidents';

  @field('elderly_id') declare elderlyId: string;
  @field('caregiver_id') declare caregiverId: string;
  @field('severity') declare severity: string;
  @field('type') declare type: string;
  @field('description') declare description: string;
  @date('occurred_at') declare occurredAt: Date;
  @field('requires_medical_attention') declare requiresMedicalAttention: boolean;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
