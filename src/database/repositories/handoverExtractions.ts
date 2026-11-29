import { Q } from '@nozbe/watermelondb';
import type { DoseOutcome } from '@/domain/emar';
import {
  CONFIRMABLE_EXTRACTION_TYPES,
  parsePayload,
  type HandoverExtractionStatus,
  type IncidentPayload,
  type MedicationLogPayload,
  type TaskPayload,
  type VitalSignPayload,
} from '@/domain/handoverExtraction';
import { t } from '@/i18n/core';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import type { DailyTask } from '../models/DailyTask';
import type { HandoverExtraction } from '../models/HandoverExtraction';
import type { Incident } from '../models/Incident';
import type { Prescription } from '../models/Prescription';
import type { VitalSign } from '../models/VitalSign';
import { DoseAlreadyRecordedError, recordDose } from './medicationLogs';
import { resolveTask, TaskAlreadyResolvedError } from './dailyTasks';

export async function updateExtractionStatus(
  extraction: HandoverExtraction,
  status: HandoverExtractionStatus,
  patch?: {
    payloadJson?: string;
    duplicateOfId?: string | null;
    matchedEntityId?: string | null;
  },
): Promise<void> {
  await writeLocal(async () => {
    await extraction.update((record) => {
      record.status = status;
      if (patch?.payloadJson != null) {
        record.payloadJson = patch.payloadJson;
      }
      if (patch && 'duplicateOfId' in patch) {
        record.duplicateOfId = patch.duplicateOfId ?? null;
      }
      if (patch && 'matchedEntityId' in patch) {
        record.matchedEntityId = patch.matchedEntityId ?? null;
      }
    });
  });
}

export async function dismissExtraction(extraction: HandoverExtraction): Promise<void> {
  await updateExtractionStatus(extraction, 'DISMISSED');
}

export async function recoverDuplicateExtraction(extraction: HandoverExtraction): Promise<void> {
  await updateExtractionStatus(extraction, 'PENDING_REVIEW', {
    duplicateOfId: null,
  });
}

export async function updateExtractionPayload(
  extraction: HandoverExtraction,
  payload: Record<string, unknown>,
): Promise<void> {
  await updateExtractionStatus(extraction, extraction.status, {
    payloadJson: JSON.stringify(payload),
  });
}

/**
 * Confirms a draft: materializes the real entity (or resolves task/dose) then marks CONFIRMED.
 * If the entity already exists, marks DUPLICATE instead.
 */
export async function confirmExtraction(
  extraction: HandoverExtraction,
  caregiverId: string,
): Promise<'CONFIRMED' | 'DUPLICATE'> {
  if (!CONFIRMABLE_EXTRACTION_TYPES.has(extraction.type)) {
    throw new Error(t('logbook:extraction.errors.notConfirmable'));
  }
  if (extraction.status === 'CONFIRMED') {
    return 'CONFIRMED';
  }
  if (extraction.status === 'DISMISSED') {
    throw new Error(t('logbook:extraction.errors.alreadyDismissed'));
  }

  switch (extraction.type) {
    case 'TASK':
      return confirmTask(extraction, caregiverId);
    case 'MEDICATION_LOG':
      return confirmMedicationLog(extraction, caregiverId);
    case 'INCIDENT':
      return confirmIncident(extraction, caregiverId);
    case 'VITAL_SIGN':
      return confirmVitalSign(extraction, caregiverId);
    default:
      throw new Error(t('logbook:extraction.errors.unsupportedType'));
  }
}

async function confirmTask(
  extraction: HandoverExtraction,
  caregiverId: string,
): Promise<'CONFIRMED' | 'DUPLICATE'> {
  const payload = parsePayload<TaskPayload>(extraction.payloadJson);
  const taskId = payload.dailyTaskId || extraction.matchedEntityId;
  if (!taskId) {
    throw new Error(t('logbook:extraction.errors.missingTask'));
  }
  try {
    const task = await database.get<DailyTask>('daily_tasks').find(taskId);
    await resolveTask(task, {
      outcome: 'COMPLETED',
      caregiverId,
      note: payload.notes?.trim() ?? '',
    });
    await updateExtractionStatus(extraction, 'CONFIRMED', { matchedEntityId: taskId });
    return 'CONFIRMED';
  } catch (err) {
    if (err instanceof TaskAlreadyResolvedError) {
      await updateExtractionStatus(extraction, 'DUPLICATE', {
        duplicateOfId: taskId,
        matchedEntityId: taskId,
      });
      return 'DUPLICATE';
    }
    throw err;
  }
}

async function confirmMedicationLog(
  extraction: HandoverExtraction,
  caregiverId: string,
): Promise<'CONFIRMED' | 'DUPLICATE'> {
  const payload = parsePayload<MedicationLogPayload>(extraction.payloadJson);
  if (!payload.prescriptionId || !payload.scheduledTime) {
    throw new Error(t('logbook:extraction.errors.missingDose'));
  }
  try {
    const prescription = await database
      .get<Prescription>('prescriptions')
      .find(payload.prescriptionId);
    const log = await recordDose({
      prescription,
      scheduledTime: Number(payload.scheduledTime),
      caregiverId,
      outcome: (payload.outcome as DoseOutcome) || 'ADMINISTERED',
      reason: payload.reason?.trim() ?? '',
    });
    await updateExtractionStatus(extraction, 'CONFIRMED', { matchedEntityId: log.id });
    return 'CONFIRMED';
  } catch (err) {
    if (err instanceof DoseAlreadyRecordedError) {
      await updateExtractionStatus(extraction, 'DUPLICATE', {
        duplicateOfId: extraction.duplicateOfId,
      });
      return 'DUPLICATE';
    }
    throw err;
  }
}

async function confirmIncident(
  extraction: HandoverExtraction,
  caregiverId: string,
): Promise<'CONFIRMED' | 'DUPLICATE'> {
  const payload = parsePayload<IncidentPayload>(extraction.payloadJson);
  if (!payload.description?.trim()) {
    throw new Error(t('logbook:extraction.errors.incidentNeedsDescription'));
  }

  const created = await writeLocal(async () => {
    const collection = database.get<Incident>('incidents');
    return collection.create((record) => {
      record.elderlyId = extraction.elderlyId;
      record.caregiverId = caregiverId;
      record.type = payload.type || 'OTHER';
      record.severity = payload.severity || 'MEDIUM';
      record.description = payload.description.trim();
      record.requiresMedicalAttention = Boolean(payload.requiresMedicalAttention);
      record.occurredAt = payload.occurredAt ? new Date(payload.occurredAt) : new Date();
    });
  });

  await updateExtractionStatus(extraction, 'CONFIRMED', { matchedEntityId: created.id });
  return 'CONFIRMED';
}

async function confirmVitalSign(
  extraction: HandoverExtraction,
  caregiverId: string,
): Promise<'CONFIRMED' | 'DUPLICATE'> {
  const payload = parsePayload<VitalSignPayload>(extraction.payloadJson);
  if (payload.valuePrimary == null || !payload.vitalType) {
    throw new Error(t('logbook:extraction.errors.missingVitalSign'));
  }

  const created = await writeLocal(async () => {
    const collection = database.get<VitalSign>('vital_signs');
    return collection.create((record) => {
      record.elderlyId = extraction.elderlyId;
      record.caregiverId = caregiverId;
      record.type = payload.vitalType;
      record.valuePrimary = Number(payload.valuePrimary);
      record.valueSecondary =
        payload.valueSecondary != null ? Number(payload.valueSecondary) : null;
      record.unit = payload.unit || '';
      record.measuredAt = payload.measuredAt ? new Date(payload.measuredAt) : new Date();
    });
  });

  await updateExtractionStatus(extraction, 'CONFIRMED', { matchedEntityId: created.id });
  return 'CONFIRMED';
}

export function observeExtractionsForHandover(handoverAudioId: string) {
  return database
    .get<HandoverExtraction>('handover_extractions')
    .query(Q.where('handover_audio_id', handoverAudioId), Q.sortBy('created_at', Q.asc))
    .observeWithColumns([
      'type',
      'status',
      'payload_json',
      'matched_entity_id',
      'duplicate_of_id',
      'source_excerpt',
    ]);
}
