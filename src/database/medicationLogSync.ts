import { Q } from '@nozbe/watermelondb';
import type { SyncChanges } from '@/api/endpoints/sync';
import { messageForDoseConflictReason, publishDoseSyncNotice } from '@/sync/doseSyncNotices';
import { database } from './index';
import type { MedicationLog } from './models';

export type SyncConflict = {
  table?: unknown;
  id?: unknown;
  deleted?: unknown;
  reason?: unknown;
  canonical?: unknown;
};

export type PendingMedicationCanonical = {
  record: Record<string, unknown>;
  provisionalId: string | null;
  reason: string | null;
};

function logicalDoseKey(prescriptionId: unknown, scheduledTime: unknown): string | null {
  if (typeof prescriptionId !== 'string' || prescriptionId.length === 0) {
    return null;
  }
  const time =
    typeof scheduledTime === 'number'
      ? scheduledTime
      : typeof scheduledTime === 'string'
        ? Number(scheduledTime)
        : scheduledTime instanceof Date
          ? scheduledTime.getTime()
          : NaN;
  if (!Number.isFinite(time)) {
    return null;
  }
  return `${prescriptionId}:${time}`;
}

function asRecordList(records: unknown): Record<string, unknown>[] {
  return Array.isArray(records) ? (records as Record<string, unknown>[]) : [];
}

function remoteUpdatedAt(record: Record<string, unknown>): number {
  const value = record.updated_at;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Cross-adapter reconcile: for remote medication_logs already in the pull, add any local
 * provisional with the same (prescription_id, scheduled_time) and a different id to `deleted`
 * so Watermelon applies remote upsert + local drop atomically. Never destroyPermanently here.
 */
export async function reconcileMedicationLogsByLogicalKey(
  changes: SyncChanges,
): Promise<SyncChanges> {
  const tableChanges = changes.medication_logs;
  if (!tableChanges) {
    return changes;
  }

  const remoteRecords = [
    ...asRecordList(tableChanges.created),
    ...asRecordList(tableChanges.updated),
  ];
  if (remoteRecords.length === 0) {
    return changes;
  }

  const remoteByKey = new Map<string, Record<string, unknown>>();
  const prescriptionIds = new Set<string>();
  for (const record of remoteRecords) {
    const key = logicalDoseKey(record.prescription_id, record.scheduled_time);
    if (!key || typeof record.prescription_id !== 'string') {
      continue;
    }
    remoteByKey.set(key, record);
    prescriptionIds.add(record.prescription_id);
  }
  if (prescriptionIds.size === 0) {
    return changes;
  }

  const locals = await database
    .get<MedicationLog>('medication_logs')
    .query(Q.where('prescription_id', Q.oneOf([...prescriptionIds])))
    .fetch();

  const byId = new Map<string, Record<string, unknown>>();
  for (const record of remoteRecords) {
    byId.set(String(record.id), record);
  }
  const deleted = new Set((tableChanges.deleted ?? []).map(String));

  for (const local of locals) {
    const key = logicalDoseKey(local.prescriptionId, local.scheduledTime.getTime());
    if (!key) {
      continue;
    }
    const remote = remoteByKey.get(key);
    if (!remote) {
      continue;
    }
    const remoteId = String(remote.id);
    if (local.id === remoteId) {
      continue;
    }
    // Logical identity of a remote row body lets us drop the provisional (other id).
    deleted.add(local.id);
    if (deleted.has(remoteId)) {
      // Remote soft-delete wins: never let that row survive as an upsert.
      byId.delete(remoteId);
    } else {
      byId.set(remoteId, remote);
    }
  }

  const upserts = [...byId.values()].filter((record) => !deleted.has(String(record.id)));
  return {
    ...changes,
    medication_logs: {
      created: [],
      updated: upserts,
      deleted: [...deleted],
    },
  };
}

/**
 * Inject 409 canonical rows only when the pull does not already carry a newer version or a
 * delete for that id, and the session still shares the original care scope. Provisional ids
 * (different from canonical) are always added to deleted so Watermelon drops them atomically.
 * Never reintroduces a tombstone and never marks the canonical as a fresh local create.
 */
export function injectCanonicalMedicationLogs(
  changes: SyncChanges,
  pendingCanonicals: ReadonlyMap<string, PendingMedicationCanonical>,
  options?: { scopeStillValid?: boolean },
): SyncChanges {
  if (pendingCanonicals.size === 0) {
    return changes;
  }
  if (options?.scopeStillValid === false) {
    // Drop provisional rows even when the canonical must not be reintroduced.
    const tableChanges = changes.medication_logs ?? { created: [], updated: [], deleted: [] };
    const deleted = new Set((tableChanges.deleted ?? []).map(String));
    for (const [canonicalId, pending] of pendingCanonicals) {
      if (pending.provisionalId && pending.provisionalId !== canonicalId) {
        deleted.add(pending.provisionalId);
      }
    }
    return {
      ...changes,
      medication_logs: {
        created: asRecordList(tableChanges.created),
        updated: asRecordList(tableChanges.updated),
        deleted: [...deleted],
      },
    };
  }

  const tableChanges = changes.medication_logs ?? { created: [], updated: [], deleted: [] };
  const deleted = new Set((tableChanges.deleted ?? []).map(String));
  const byId = new Map<string, Record<string, unknown>>();
  for (const record of [
    ...asRecordList(tableChanges.created),
    ...asRecordList(tableChanges.updated),
  ]) {
    byId.set(String(record.id), record);
  }

  for (const [canonicalId, pending] of pendingCanonicals) {
    if (pending.provisionalId && pending.provisionalId !== canonicalId) {
      deleted.add(pending.provisionalId);
    }
    if (deleted.has(canonicalId)) {
      // Never reintroduce a tombstone.
      continue;
    }
    const existing = byId.get(canonicalId);
    if (existing && remoteUpdatedAt(existing) >= remoteUpdatedAt(pending.record)) {
      continue;
    }
    byId.set(canonicalId, pending.record);
  }

  return {
    ...changes,
    medication_logs: {
      created: [],
      updated: [...byId.values()].filter((record) => !deleted.has(String(record.id))),
      deleted: [...deleted],
    },
  };
}

export function collectMedicationLogConflicts(
  conflicts: SyncConflict[],
  remoteDeletes: Map<string, Set<string>>,
  pendingCanonicals: Map<string, PendingMedicationCanonical>,
  scope: { userId: string; elderlyId: string } | null,
): void {
  for (const conflict of conflicts) {
    if (conflict.table !== 'medication_logs' || typeof conflict.id !== 'string') {
      continue;
    }
    const reason = typeof conflict.reason === 'string' ? conflict.reason : null;
    const canonical =
      conflict.canonical && typeof conflict.canonical === 'object'
        ? (conflict.canonical as Record<string, unknown>)
        : null;

    if (conflict.deleted === true && !canonical) {
      const ids = remoteDeletes.get('medication_logs') ?? new Set<string>();
      ids.add(conflict.id);
      remoteDeletes.set('medication_logs', ids);
      if (scope) {
        publishDoseSyncNotice(messageForDoseConflictReason(reason), {
          userId: scope.userId,
          elderlyId: scope.elderlyId,
          reason,
        });
      }
      continue;
    }

    if (canonical && typeof canonical.id === 'string') {
      const canonicalId = String(canonical.id);
      pendingCanonicals.set(canonicalId, {
        record: canonical,
        provisionalId: conflict.id !== canonicalId ? conflict.id : null,
        reason,
      });
      if (scope && (reason === 'DOSE_ALREADY_RECORDED' || reason === 'DOSE_NO_LONGER_SCHEDULED')) {
        publishDoseSyncNotice(messageForDoseConflictReason(reason), {
          userId: scope.userId,
          elderlyId: scope.elderlyId,
          reason,
        });
      }
    }
  }
}

/**
 * Same-id medication_logs: Watermelon must not keep local `_changed` over the canonical remote.
 */
export function medicationLogConflictResolver(
  table: string,
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
  resolved: Record<string, unknown>,
): Record<string, unknown> {
  if (table !== 'medication_logs') {
    return resolved;
  }
  const sanitized = { ...remote };
  delete sanitized._status;
  delete sanitized._changed;
  return {
    ...sanitized,
    id: local.id,
    _status: 'synced',
    _changed: '',
  };
}
