import { writeLocal } from '../localWrites';
import { Q } from '@nozbe/watermelondb';
import {
  hasErrors,
  parseDose,
  validateMedication,
  validatePrescription,
  type MedicationDraft,
  type PrescriptionDraft,
} from '@/domain/medication';
import { t } from '@/i18n/core';
import { database } from '../index';
import type { Medication, Prescription } from '../models';

// El id lo genera el formulario al abrirse: reenviar la misma operación devuelve el registro ya
// guardado en lugar de crear otro.

export async function createMedication(
  id: string,
  elderlyId: string,
  draft: MedicationDraft,
): Promise<Medication> {
  if (hasErrors(validateMedication(draft))) {
    throw new Error(t('medication:errors.invalidMedication'));
  }

  return writeLocal(async () => {
    const collection = database.get<Medication>('medications');
    const [existing] = await collection.query(Q.where('id', id)).fetch();
    if (existing) {
      return existing;
    }
    return collection.create((record) => {
      record._raw.id = id;
      record.elderlyId = elderlyId;
      record.name = draft.name.trim();
      record.activeIngredient = draft.activeIngredient.trim() || null;
      record.format = draft.format;
    });
  });
}

type ValidPrescription = {
  medicationId: string;
  startDate: string;
  amount: number;
  unit: string;
};

function assertValidPrescription(draft: PrescriptionDraft): ValidPrescription {
  const dose = parseDose(draft.dose);
  if (hasErrors(validatePrescription(draft)) || !dose || !draft.medicationId || !draft.startDate) {
    throw new Error(t('medication:errors.invalidPrescription'));
  }
  return {
    medicationId: draft.medicationId,
    startDate: draft.startDate,
    amount: dose.amount,
    unit: dose.unit,
  };
}

function applyPrescription(
  record: Prescription,
  draft: PrescriptionDraft,
  valid: ValidPrescription,
): void {
  record.medicationId = valid.medicationId;
  record.doseAmount = valid.amount;
  record.doseUnit = valid.unit;
  record.frequencyHours = Number(draft.frequencyHours);
  record.intakeTime = draft.intakeTime;
  record.startDate = valid.startDate;
  record.endDate = draft.endDate?.trim() || null;
  record.instructions = draft.instructions.trim() || null;
}

async function assertMedicationOf(elderlyId: string, medicationId: string): Promise<void> {
  const [medication] = await database
    .get<Medication>('medications')
    .query(Q.where('id', medicationId), Q.where('elderly_id', elderlyId))
    .fetch();
  if (!medication) {
    throw new Error(t('medication:errors.medicationUnavailable'));
  }
}

export async function createPrescription(
  id: string,
  elderlyId: string,
  draft: PrescriptionDraft,
): Promise<Prescription> {
  const valid = assertValidPrescription(draft);

  return writeLocal(async () => {
    const collection = database.get<Prescription>('prescriptions');
    const [existing] = await collection.query(Q.where('id', id)).fetch();
    if (existing) {
      return existing;
    }
    await assertMedicationOf(elderlyId, valid.medicationId);

    return collection.create((record) => {
      record._raw.id = id;
      record.elderlyId = elderlyId;
      applyPrescription(record, draft, valid);
    });
  });
}

export async function updatePrescription(
  prescription: Prescription,
  draft: PrescriptionDraft,
): Promise<void> {
  const valid = assertValidPrescription(draft);

  await writeLocal(async () => {
    await assertMedicationOf(prescription.elderlyId, valid.medicationId);
    await prescription.update((record) => applyPrescription(record, draft, valid));
  });
}

/** Borrado lógico: la baja llega al servidor con la sincronización. */
export async function deletePrescription(prescription: Prescription): Promise<void> {
  await writeLocal(async () => {
    await prescription.markAsDeleted();
  });
}
