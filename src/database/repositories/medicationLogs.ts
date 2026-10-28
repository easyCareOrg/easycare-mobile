import { Q } from '@nozbe/watermelondb';
import { encodeReason, logStatusFor, validateReason, type DoseOutcome } from '@/domain/emar';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import { medicationLogId } from '../ids';
import type { MedicationLog, Prescription } from '../models';

/** La toma ya tiene un registro: el original se conserva y no se crea otro. */
export class DoseAlreadyRecordedError extends Error {
  constructor(
    readonly status: string,
    readonly administeredAt: number | null,
  ) {
    super('Esta toma ya se ha registrado.');
    this.name = 'DoseAlreadyRecordedError';
  }
}

export type DoseRecord = {
  prescription: Prescription;
  /** Hora prevista, epoch ms. */
  scheduledTime: number;
  caregiverId: string;
  outcome: DoseOutcome;
  reason: string;
};

/**
 * Guarda la toma en local (la sincronización la sube después). La hora real es la del momento
 * en que el cuidador confirma, no la de la sincronización.
 *
 * El registro es inmutable: si ya existe uno para esa pauta y hora, con el id determinista o
 * llegado del servidor, se lanza `DoseAlreadyRecordedError`. La consulta es SQL para ver también
 * los registros marcados como borrados.
 */
export async function recordDose(input: DoseRecord): Promise<MedicationLog> {
  const reasonError = validateReason(input.outcome, input.reason);
  if (reasonError) {
    throw new Error(reasonError);
  }

  const id = medicationLogId(input.prescription.id, input.scheduledTime);

  return writeLocal(async () => {
    const collection = database.get<MedicationLog>('medication_logs');
    const [existing]: { status: string; administered_at: number | null }[] = await collection
      .query(
        Q.unsafeSqlQuery(
          'SELECT status, administered_at FROM medication_logs ' +
            'WHERE id = ? OR (prescription_id = ? AND scheduled_time = ?) LIMIT 1',
          [id, input.prescription.id, input.scheduledTime],
        ),
      )
      .unsafeFetchRaw();
    if (existing) {
      throw new DoseAlreadyRecordedError(existing.status, existing.administered_at);
    }

    const now = new Date();
    return collection.create((log) => {
      log._raw.id = id;
      log.prescriptionId = input.prescription.id;
      log.caregiverId = input.caregiverId;
      log.scheduledTime = new Date(input.scheduledTime);
      log.administeredAt = input.outcome === 'ADMINISTERED' ? now : null;
      log.status = logStatusFor(input.outcome);
      log.exceptionReason = encodeReason(input.outcome, input.reason);
    });
  });
}
