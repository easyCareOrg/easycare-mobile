import type { AuthUser } from '@/api/types';
import type {
  IncidentSeverityKey,
  IncidentTypeKey,
  VitalSignTypeKey,
} from '@/components/screens/logbook/types';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { Incident } from '@/database/models/Incident';
import type {
  LogbookAttachment,
  LogbookAttachmentEntryType,
} from '@/database/models/LogbookAttachment';
import type { VitalSign } from '@/database/models/VitalSign';
import { fetchElderlyIds } from '@/database/scope';
import type { DraftAttachment } from '@/domain/attachments';
import { t } from '@/i18n/core';
import {
  cleanupTempAttachmentUri,
  deletePersistedAttachmentFile,
  persistDraftAttachmentToDocuments,
} from '@/services/logbookAttachmentPrepare';
import { drainLogbookAttachmentUploads } from '@/services/logbookAttachmentWorker';

const LOCAL_ATTACHMENT_PLACEHOLDER = 'pending://local';

async function prepareDurableAttachments(
  drafts: readonly DraftAttachment[] | undefined,
): Promise<DraftAttachment[]> {
  if (!drafts || drafts.length === 0) {
    return [];
  }
  const persisted: DraftAttachment[] = [];
  try {
    for (const draft of drafts) {
      persisted.push(await persistDraftAttachmentToDocuments(draft));
    }
    return persisted;
  } catch (error) {
    for (const item of persisted) {
      deletePersistedAttachmentFile(item.localUri);
    }
    throw error;
  }
}

async function createAttachmentRows(params: {
  elderlyId: string;
  caregiverId: string;
  entryType: LogbookAttachmentEntryType;
  entryId: string;
  attachments: readonly DraftAttachment[];
}): Promise<void> {
  if (params.attachments.length === 0) {
    return;
  }
  const collection = database.get<LogbookAttachment>('logbook_attachments');
  for (const item of params.attachments) {
    await collection.create((record) => {
      record._raw.id = item.id;
      record.elderlyId = params.elderlyId;
      record.caregiverId = params.caregiverId;
      record.entryType = params.entryType;
      record.entryId = params.entryId;
      record.fileName = item.fileName;
      record.mimeType = item.mimeType;
      record.fileSize = item.fileSize;
      record.fileUrl = LOCAL_ATTACHMENT_PLACEHOLDER;
      record.localFilePath = item.localUri;
      record.urlType = 'LOCAL';
      record.uploadStatus = 'PENDING';
    });
  }
}

export async function createIncidentWithAttachments(params: {
  user: AuthUser;
  elderlyId: string;
  payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
    attachments?: DraftAttachment[];
  };
}): Promise<Incident> {
  const { user, elderlyId, payload } = params;
  const rawDrafts = payload.attachments ?? [];
  const persisted = await prepareDurableAttachments(rawDrafts);

  try {
    const created = await writeLocal(async () => {
      if (!(await fetchElderlyIds(user)).includes(elderlyId)) {
        throw new Error(t('errors:generic.elderlyUnavailable'));
      }
      const incident = await database.get<Incident>('incidents').create((record) => {
        record.elderlyId = elderlyId;
        record.caregiverId = user.userId;
        record.type = payload.type;
        record.severity = payload.severity;
        record.description = payload.description;
        record.occurredAt = new Date();
        record.requiresMedicalAttention = payload.requiresMedicalAttention;
      });
      await createAttachmentRows({
        elderlyId,
        caregiverId: user.userId,
        entryType: 'INCIDENT',
        entryId: incident.id,
        attachments: persisted,
      });
      return incident;
    });

    for (const draft of rawDrafts) {
      cleanupTempAttachmentUri(draft.localUri);
    }
    if (persisted.length > 0) {
      void drainLogbookAttachmentUploads();
    }
    return created;
  } catch (error) {
    for (const item of persisted) {
      deletePersistedAttachmentFile(item.localUri);
    }
    throw error;
  }
}

export async function createVitalSignWithAttachments(params: {
  user: AuthUser;
  elderlyId: string;
  payload: {
    type: VitalSignTypeKey;
    unit: string;
    primaryValue: number;
    secondaryValue: number | null;
    customVitalTypeId?: string | null;
    customName?: string | null;
    attachments?: DraftAttachment[];
  };
}): Promise<VitalSign> {
  const { user, elderlyId, payload } = params;
  const rawDrafts = payload.attachments ?? [];
  const persisted = await prepareDurableAttachments(rawDrafts);

  try {
    const created = await writeLocal(async () => {
      if (!(await fetchElderlyIds(user)).includes(elderlyId)) {
        throw new Error(t('errors:generic.elderlyUnavailable'));
      }
      const vital = await database.get<VitalSign>('vital_signs').create((record) => {
        record.elderlyId = elderlyId;
        record.caregiverId = user.userId;
        record.type = payload.type;
        record.valuePrimary = payload.primaryValue;
        record.valueSecondary = payload.secondaryValue;
        record.unit = payload.unit;
        record.measuredAt = new Date();
        record.customVitalTypeId = payload.customVitalTypeId ?? null;
        record.customName = payload.customName ?? null;
      });
      await createAttachmentRows({
        elderlyId,
        caregiverId: user.userId,
        entryType: 'VITAL_SIGN',
        entryId: vital.id,
        attachments: persisted,
      });
      return vital;
    });

    for (const draft of rawDrafts) {
      cleanupTempAttachmentUri(draft.localUri);
    }
    if (persisted.length > 0) {
      void drainLogbookAttachmentUploads();
    }
    return created;
  } catch (error) {
    for (const item of persisted) {
      deletePersistedAttachmentFile(item.localUri);
    }
    throw error;
  }
}
