import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';

export class Elderly extends Model {
  static table = 'elderlies';

  @field('family_coordinator_id') declare familyCoordinatorId: string;
  @field('first_name') declare firstName: string;
  @field('last_name') declare lastName: string;
  @field('birth_date') declare birthDate: string | null;
  @field('blood_type') declare bloodType: string | null;
  /** Comma-separated list; parse with `parseList` from src/domain/textList.ts. */
  @field('allergies') declare allergies: string | null;
  /** SIP health card number (digits only). */
  @field('sip_number') declare sipNumber: string | null;
  /** Comma-separated list; parse with `parseList` from src/domain/textList.ts. */
  @field('pathologies') declare pathologies: string | null;
  @field('doctor_name') declare doctorName: string | null;
  @field('doctor_phone') declare doctorPhone: string | null;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;
}
