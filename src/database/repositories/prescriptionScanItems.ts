import { Q } from '@nozbe/watermelondb';
import { newUuid } from '@/database/ids';
import {
  hasErrors,
  parseDose,
  validateMedication,
  validatePrescription,
  type MedicationDraft,
  type PrescriptionDraft,
} from '@/domain/medication';
import {
  parsePrescriptionScanPayload,
  payloadToMedicationDraft,
  payloadToPrescriptionDraft,
  type PrescriptionScanPayload,
} from '@/domain/prescriptionScan';
import { discardPrescriptionScan as discardPrescriptionScanApi } from '@/api/endpoints/prescriptionScans';
import { isOnline } from '@/services/connectivity';
import { runSyncSafe } from '@/services/syncService';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import type { Medication } from '../models/Medication';
import type { PrescriptionScan } from '../models/PrescriptionScan';
import type {
  PrescriptionScanItem,
  PrescriptionScanItemStatus,
} from '../models/PrescriptionScanItem';
import { createMedication, createPrescription } from './medications';
import { deleteLocalImageBestEffort } from './prescriptionScans';

export function observeItemsForScan(scanId: string) {
  return database
    .get<PrescriptionScanItem>('prescription_scan_items')
    .query(Q.where('prescription_scan_id', scanId), Q.sortBy('created_at', Q.asc))
    .observeWithColumns([
      'status',
      'payload_json',
      'matched_medication_id',
      'matched_prescription_id',
      'duplicate_of_id',
      'confidence',
    ]);
}

export async function updateItemPayload(
  item: PrescriptionScanItem,
  payload: PrescriptionScanPayload,
): Promise<void> {
  await writeLocal(async () => {
    await item.update((record) => {
      record.payloadJson = JSON.stringify(payload);
    });
  });
}

async function setItemStatus(
  item: PrescriptionScanItem,
  status: PrescriptionScanItemStatus,
  patch?: {
    matchedMedicationId?: string | null;
    matchedPrescriptionId?: string | null;
    payloadJson?: string;
  },
): Promise<void> {
  await writeLocal(async () => {
    await item.update((record) => {
      record.status = status;
      if (patch && 'matchedMedicationId' in patch) {
        record.matchedMedicationId = patch.matchedMedicationId ?? null;
      }
      if (patch && 'matchedPrescriptionId' in patch) {
        record.matchedPrescriptionId = patch.matchedPrescriptionId ?? null;
      }
      if (patch?.payloadJson != null) {
        record.payloadJson = patch.payloadJson;
      }
    });
  });
}

export async function dismissItem(item: PrescriptionScanItem): Promise<void> {
  await setItemStatus(item, 'DISMISSED');
}

export async function dismissAllItems(items: PrescriptionScanItem[]): Promise<void> {
  for (const item of items) {
    if (item.status === 'PENDING_REVIEW' || item.status === 'DUPLICATE') {
      await dismissItem(item);
    }
  }
}

export type ConfirmScanItemInput = {
  itemId: string;
  selected: boolean;
  payload: PrescriptionScanPayload;
  /** When true, create prescription even if marked DUPLICATE. */
  confirmDuplicate?: boolean;
};

/**
 * Confirms selected scan items into eMAR (medication + prescription), dismisses the rest,
 * clears local image, and asks the server to discard remote storage when online.
 */
export async function confirmSelectedItems(
  scan: PrescriptionScan,
  inputs: ConfirmScanItemInput[],
): Promise<void> {
  const items = await database
    .get<PrescriptionScanItem>('prescription_scan_items')
    .query(Q.where('prescription_scan_id', scan.id))
    .fetch();
  const byId = new Map(items.map((item) => [item.id, item]));

  const selected = inputs.filter((input) => input.selected);
  for (const input of selected) {
    const medDraft = payloadToMedicationDraft(input.payload);
    if (!input.payload.format) {
      throw new Error('Elige el formato del medicamento en todos los ítems seleccionados.');
    }
    if (hasErrors(validateMedication(medDraft))) {
      throw new Error('Revisa los datos del medicamento: hay campos sin completar.');
    }
    const rxDraft = payloadToPrescriptionDraft(input.payload, 'pending');
    // Validate prescription fields except medicationId (assigned next).
    const rxErrors = validatePrescription({ ...rxDraft, medicationId: 'pending' });
    delete rxErrors.medicationId;
    if (hasErrors(rxErrors)) {
      throw new Error('Revisa las pautas: hay campos obligatorios sin completar.');
    }
  }

  for (const input of selected) {
    const item = byId.get(input.itemId);
    if (!item) {
      continue;
    }
    if (item.status === 'DUPLICATE' && !input.confirmDuplicate) {
      throw new Error('Confirma explícitamente los medicamentos duplicados antes de guardar.');
    }

    const medDraft: MedicationDraft = {
      ...payloadToMedicationDraft(input.payload),
      format: input.payload.format!,
    };

    let medicationId = item.matchedMedicationId;
    if (medicationId) {
      const [existingMed] = await database
        .get<Medication>('medications')
        .query(Q.where('id', medicationId), Q.where('elderly_id', scan.elderlyId))
        .fetch();
      if (!existingMed) {
        medicationId = null;
      }
    }
    if (!medicationId) {
      const created = await createMedication(newUuid(), scan.elderlyId, medDraft);
      medicationId = created.id;
    }

    const rxDraft: PrescriptionDraft = payloadToPrescriptionDraft(input.payload, medicationId);
    if (hasErrors(validatePrescription(rxDraft)) || !parseDose(rxDraft.dose)) {
      throw new Error('Revisa los datos de la pauta médica.');
    }

    const prescription = await createPrescription(newUuid(), scan.elderlyId, rxDraft);
    await setItemStatus(item, 'CONFIRMED', {
      matchedMedicationId: medicationId,
      matchedPrescriptionId: prescription.id,
      payloadJson: JSON.stringify(input.payload),
    });
  }

  const selectedIds = new Set(selected.map((s) => s.itemId));
  for (const item of items) {
    if (
      !selectedIds.has(item.id) &&
      (item.status === 'PENDING_REVIEW' || item.status === 'DUPLICATE')
    ) {
      await dismissItem(item);
    }
  }

  await deleteLocalImageBestEffort(scan);
  if (isOnline()) {
    try {
      await discardPrescriptionScanApi(scan.id);
    } catch (error) {
      console.warn('[prescriptionScanItems] discard after confirm failed', scan.id, error);
    }
  }
  await writeLocal(async () => {
    for (const item of items) {
      try {
        await item.markAsDeleted();
      } catch {
        // Already deleted
      }
    }
    await scan.markAsDeleted();
  });
  void runSyncSafe();
}

export async function discardScanAndItems(
  scan: PrescriptionScan,
  items: PrescriptionScanItem[],
): Promise<void> {
  await dismissAllItems(items);
  await deleteLocalImageBestEffort(scan);
  if (isOnline()) {
    try {
      await discardPrescriptionScanApi(scan.id);
    } catch (error) {
      console.warn('[prescriptionScanItems] discard API failed', scan.id, error);
    }
  }
  await writeLocal(async () => {
    for (const item of items) {
      try {
        await item.markAsDeleted();
      } catch {
        // Already deleted
      }
    }
    await scan.markAsDeleted();
  });
  void runSyncSafe();
}

export function parseItemPayload(item: PrescriptionScanItem): PrescriptionScanPayload {
  return parsePrescriptionScanPayload(item.payload);
}
