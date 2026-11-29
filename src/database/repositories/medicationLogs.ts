import { Q } from '@nozbe/watermelondb';
import {
  encodeReason,
  logStatusFor,
  scheduledTimesOnMadrid,
  validateReason,
  type DoseOutcome,
} from '@/domain/emar';
import { madridIsoDateFromEpoch } from '@/domain/madridTime';
import { t } from '@/i18n/core';
import { database } from '../index';
import { writeLocal, writeLocalWithToken, type LocalWriteToken } from '../localWrites';
import { medicationLogId } from '../ids';
import type { MedicationLog, Prescription } from '../models';

/** La toma ya tiene un registro: el original se conserva y no se crea otro. */
export class DoseAlreadyRecordedError extends Error {
  constructor(
    readonly status: string,
    readonly administeredAt: number | null,
  ) {
    super(t('medication:errors.doseAlreadyRecorded'));
    this.name = 'DoseAlreadyRecordedError';
  }
}

export type DoseRecord = {
  prescription: Prescription;
  /** Hora prevista, epoch ms (Europe/Madrid wall). */
  scheduledTime: number;
  caregiverId: string;
  outcome: DoseOutcome;
  reason: string;
  /** Civil day of the medication module ("yyyy-MM-dd") in Europe/Madrid. */
  moduleDate?: string;
  token?: LocalWriteToken;
};

async function findExistingDose(
  id: string,
  prescriptionId: string,
  scheduledTime: number,
): Promise<{ status: string; administeredAt: number | null } | null> {
  const deletedIds = await database.adapter.getDeletedRecords('medication_logs');
  if (deletedIds.includes(id)) {
    return { status: 'ADMINISTERED', administeredAt: null };
  }

  try {
    const byId = await database.get<MedicationLog>('medication_logs').find(id);
    return {
      status: byId.status,
      administeredAt: byId.administeredAt ? byId.administeredAt.getTime() : null,
    };
  } catch {
    // Not found by id.
  }

  const matches = await database
    .get<MedicationLog>('medication_logs')
    .query(Q.where('prescription_id', prescriptionId), Q.where('scheduled_time', scheduledTime))
    .fetch();
  if (matches.length === 0) {
    return null;
  }
  const match = matches[0];
  return {
    status: match.status,
    administeredAt: match.administeredAt ? match.administeredAt.getTime() : null,
  };
}

/**
 * Guarda la toma en local (la sincronización la sube después). La hora real es la del momento
 * en que se confirma, no la de la sincronización.
 */
export async function recordDose(input: DoseRecord): Promise<MedicationLog> {
  const reasonError = validateReason(input.outcome, input.reason);
  if (reasonError) {
    throw new Error(reasonError);
  }

  const id = medicationLogId(input.prescription.id, input.scheduledTime);
  const token = input.token;
  const moduleDate = input.moduleDate ?? madridIsoDateFromEpoch(input.scheduledTime);

  const work = async () => {
    if (token && input.prescription.elderlyId !== token.elderlyId) {
      throw new Error(t('errors:localWrite.careContextChanged'));
    }

    const madridDay = madridIsoDateFromEpoch(input.scheduledTime);
    if (madridDay !== moduleDate) {
      throw new Error(t('medication:errors.doseWrongDay'));
    }

    const stillScheduled = scheduledTimesOnMadrid(input.prescription, moduleDate).includes(
      input.scheduledTime,
    );
    if (!stillScheduled) {
      throw new Error(t('medication:errors.doseNoLongerScheduled'));
    }

    const existing = await findExistingDose(id, input.prescription.id, input.scheduledTime);
    if (existing) {
      throw new DoseAlreadyRecordedError(existing.status, existing.administeredAt);
    }

    const now = new Date();
    return database.get<MedicationLog>('medication_logs').create((log) => {
      log._raw.id = id;
      log.prescriptionId = input.prescription.id;
      log.caregiverId = input.caregiverId;
      log.scheduledTime = new Date(input.scheduledTime);
      log.administeredAt = input.outcome === 'ADMINISTERED' ? now : null;
      log.status = logStatusFor(input.outcome);
      log.exceptionReason = encodeReason(input.outcome, input.reason);
    });
  };

  return token ? writeLocalWithToken(token, work) : writeLocal(work);
}
