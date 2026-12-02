import { Q } from '@nozbe/watermelondb';
import type { Observable } from 'rxjs';
import type { AuthUser } from '@/api/types';
import {
  cleanCustomVitalText,
  validateCustomVitalInput,
  type CustomVitalValidationErrorCode,
} from '@/domain/customVitals';
import { t } from '@/i18n/core';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import { CustomVitalType } from '../models/CustomVitalType';
import { fetchElderlyIds } from '../scope';

const collection = () => database.get<CustomVitalType>('custom_vital_types');

export type CreateCustomVitalTypeResult =
  | { ok: true; record: CustomVitalType }
  | { ok: false; field: 'name' | 'unit'; code: CustomVitalValidationErrorCode };

/** Observes all custom vital sign definitions for an elderly person, sorted by name. */
export function observeCustomVitalTypes(elderlyId: string): Observable<CustomVitalType[]> {
  return collection()
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('name', Q.asc))
    .observeWithColumns(['name', 'unit', 'caregiver_id']);
}

/** Creates a custom vital sign definition locally (offline-first) after validating uniqueness. */
export async function createCustomVitalType(params: {
  user: AuthUser;
  elderlyId: string;
  name: string;
  unit: string;
}): Promise<CreateCustomVitalTypeResult> {
  const { user, elderlyId } = params;
  const rawName = cleanCustomVitalText(params.name);
  const rawUnit = cleanCustomVitalText(params.unit);

  return writeLocal(async (): Promise<CreateCustomVitalTypeResult> => {
    if (!(await fetchElderlyIds(user)).includes(elderlyId)) {
      throw new Error(t('errors:generic.elderlyUnavailable'));
    }

    const existing = await collection().query(Q.where('elderly_id', elderlyId)).fetch();
    const validation = validateCustomVitalInput(
      { name: rawName, unit: rawUnit },
      existing.map((item) => ({ name: item.name })),
    );
    if (!validation.ok) {
      return validation;
    }

    const created = await collection().create((record) => {
      record.elderlyId = elderlyId;
      record.caregiverId = user.userId;
      record.name = validation.name;
      record.unit = validation.unit;
    });
    return { ok: true, record: created };
  });
}
