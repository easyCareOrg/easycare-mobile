import { Q } from '@nozbe/watermelondb';
import type { SyncChanges } from '@/api/endpoints/sync';
import { normalizeCustomVitalName } from '@/domain/customVitals';
import { database } from './index';
import type { CustomVitalType, VitalSign } from './models';
import type { SyncConflict } from './medicationLogSync';

export type PendingCustomVitalCanonical = {
  record: Record<string, unknown>;
  provisionalId: string | null;
};

function asRecordList(records: unknown): Record<string, unknown>[] {
  return Array.isArray(records) ? (records as Record<string, unknown>[]) : [];
}

function remoteUpdatedAt(record: Record<string, unknown>): number {
  const value = record.updated_at;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function logicalKey(elderlyId: unknown, name: unknown): string | null {
  if (typeof elderlyId !== 'string' || elderlyId.length === 0) {
    return null;
  }
  const normalized = normalizeCustomVitalName(typeof name === 'string' ? name : '');
  if (!normalized) {
    return null;
  }
  return `${elderlyId}:${normalized}`;
}

export function collectCustomVitalConflicts(
  conflicts: SyncConflict[],
  pendingCanonicals: Map<string, PendingCustomVitalCanonical>,
): void {
  for (const conflict of conflicts) {
    if (conflict.table !== 'custom_vital_types' || typeof conflict.id !== 'string') {
      continue;
    }
    const canonical =
      conflict.canonical && typeof conflict.canonical === 'object'
        ? (conflict.canonical as Record<string, unknown>)
        : null;
    if (canonical && typeof canonical.id === 'string') {
      const canonicalId = String(canonical.id);
      pendingCanonicals.set(canonicalId, {
        record: canonical,
        provisionalId: conflict.id !== canonicalId ? conflict.id : null,
      });
    }
  }
}

export function injectCanonicalCustomVitalTypes(
  changes: SyncChanges,
  pendingCanonicals: ReadonlyMap<string, PendingCustomVitalCanonical>,
  remappedIds: Map<string, string>,
  options?: { scopeStillValid?: boolean },
): SyncChanges {
  if (pendingCanonicals.size === 0) {
    return changes;
  }

  const tableChanges = changes.custom_vital_types ?? { created: [], updated: [], deleted: [] };
  const deleted = new Set((tableChanges.deleted ?? []).map(String));

  if (options?.scopeStillValid === false) {
    for (const [canonicalId, pending] of pendingCanonicals) {
      if (pending.provisionalId && pending.provisionalId !== canonicalId) {
        deleted.add(pending.provisionalId);
        remappedIds.set(pending.provisionalId, canonicalId);
      }
    }
    return {
      ...changes,
      custom_vital_types: {
        created: asRecordList(tableChanges.created),
        updated: asRecordList(tableChanges.updated),
        deleted: [...deleted],
      },
    };
  }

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
      byId.delete(pending.provisionalId);
      remappedIds.set(pending.provisionalId, canonicalId);
    }
    if (deleted.has(canonicalId)) {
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
    custom_vital_types: {
      created: [],
      updated: [...byId.values()].filter((record) => !deleted.has(String(record.id))),
      deleted: [...deleted],
    },
  };
}

/**
 * Reconciles incoming remote `custom_vital_types` against local offline-created duplicates with the
 * same normalized (elderly_id, name), dropping the provisional row atomically on pull and storing
 * `provisionalId -> canonicalId` so offline readings can be remapped cleanly before push.
 */
export async function reconcileCustomVitalTypesByLogicalKey(
  changes: SyncChanges,
  remappedIds: Map<string, string>,
): Promise<SyncChanges> {
  const tableChanges = changes.custom_vital_types;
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
  const elderlyIds = new Set<string>();
  for (const record of remoteRecords) {
    const key = logicalKey(record.elderly_id, record.name);
    if (!key || typeof record.elderly_id !== 'string') {
      continue;
    }
    remoteByKey.set(key, record);
    elderlyIds.add(record.elderly_id);
  }
  if (elderlyIds.size === 0) {
    return changes;
  }

  const locals = await database
    .get<CustomVitalType>('custom_vital_types')
    .query(Q.where('elderly_id', Q.oneOf([...elderlyIds])))
    .fetch();

  const byId = new Map<string, Record<string, unknown>>();
  for (const record of remoteRecords) {
    byId.set(String(record.id), record);
  }
  const deleted = new Set((tableChanges.deleted ?? []).map(String));

  for (const local of locals) {
    const key = logicalKey(local.elderlyId, local.name);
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
    deleted.add(local.id);
    byId.delete(local.id);
    remappedIds.set(local.id, remoteId);
    if (deleted.has(remoteId)) {
      byId.delete(remoteId);
    } else {
      byId.set(remoteId, remote);
    }
  }

  return {
    ...changes,
    custom_vital_types: {
      created: [],
      updated: [...byId.values()].filter((record) => !deleted.has(String(record.id))),
      deleted: [...deleted],
    },
  };
}

/** Rewrites provisional `custom_vital_type_id` references on outgoing `vital_signs` before push. */
export function remapVitalSignCustomTypeIds(
  changes: SyncChanges,
  remappedIds: ReadonlyMap<string, string>,
): SyncChanges {
  if (remappedIds.size === 0 || !changes.vital_signs) {
    return changes;
  }

  const rewrite = (records: Record<string, unknown>[] | undefined) =>
    (records ?? []).map((record) => {
      const current = record.custom_vital_type_id;
      if (typeof current !== 'string') {
        return record;
      }
      const nextId = remappedIds.get(current);
      if (!nextId || nextId === current) {
        return record;
      }
      return { ...record, custom_vital_type_id: nextId };
    });

  return {
    ...changes,
    vital_signs: {
      ...changes.vital_signs,
      created: rewrite(changes.vital_signs.created as Record<string, unknown>[] | undefined),
      updated: rewrite(changes.vital_signs.updated as Record<string, unknown>[] | undefined),
    },
  };
}

/** Updates local `vital_signs` rows after `synchronize()` so their FK points to the canonical ID. */
export async function applyCustomVitalRemapsToLocalVitals(
  remappedIds: ReadonlyMap<string, string>,
): Promise<void> {
  if (remappedIds.size === 0) {
    return;
  }
  const provisionalIds = [...remappedIds.keys()];
  const rowsToUpdate = await database
    .get<VitalSign>('vital_signs')
    .query(Q.where('custom_vital_type_id', Q.oneOf(provisionalIds)))
    .fetch();

  if (rowsToUpdate.length === 0) {
    return;
  }

  await database.write(async () => {
    for (const row of rowsToUpdate) {
      const current = row.customVitalTypeId;
      if (!current) {
        continue;
      }
      const canonical = remappedIds.get(current);
      if (canonical && canonical !== current) {
        await row.update((record) => {
          record.customVitalTypeId = canonical;
        });
      }
    }
  });
}
