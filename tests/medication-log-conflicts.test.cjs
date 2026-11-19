const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');
const { schema } = loadTypescript('src/database/schema.ts');
const migrations = loadTypescript('src/database/migrations.ts').default;
const models = loadTypescript('src/database/models/index.ts');
const { ApiError } = loadTypescript('src/api/errors.ts');
const { medicationLogId } = loadTypescript('src/database/ids.ts');

const EMPTY = { created: [], updated: [], deleted: [] };

function fixture(endpoints) {
  const database = new Database({
    adapter: new Loki({
      schema,
      migrations,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
  const load = createTypescriptLoader({
    './index': { database },
    '@/api/endpoints/sync': {
      pullSync: async (lastPulledAt, signal) => {
        const response = await endpoints.pullSync(lastPulledAt, signal);
        return {
          ...response,
          changes: {
            care_shifts: EMPTY,
            care_visits: EMPTY,
            ...response.changes,
          },
        };
      },
      pushSync: endpoints.pushSync,
    },
    '@/api/errors': { ApiError, isApiError: (e) => e instanceof ApiError },
  });
  const syncModule = load('src/database/sync.ts');
  const medicationLogSync = load('src/database/medicationLogSync.ts');
  return {
    database,
    sync: syncModule.syncDatabase,
    reconcile: medicationLogSync.reconcileMedicationLogsByLogicalKey,
    inject: medicationLogSync.injectCanonicalMedicationLogs,
    conflictResolver: medicationLogSync.medicationLogConflictResolver,
    collectConflicts: medicationLogSync.collectMedicationLogConflicts,
    clearNotices: load('src/sync/doseSyncNotices.ts').clearDoseSyncNotices,
    getNotices: load('src/sync/doseSyncNotices.ts').getDoseSyncNotices,
  };
}

function logRecord(id, prescriptionId, scheduledTime, overrides = {}) {
  return {
    id,
    prescription_id: prescriptionId,
    caregiver_id: randomUUID(),
    scheduled_time: scheduledTime,
    administered_at: scheduledTime + 60_000,
    status: 'ADMINISTERED',
    exception_reason: null,
    created_at: scheduledTime,
    updated_at: scheduledTime,
    ...overrides,
  };
}

test('reconcile marks provisional id as pull deleted and keeps remote + unrelated batch rows', async () => {
  const prescriptionId = randomUUID();
  const otherPrescriptionId = randomUUID();
  const scheduledTime = Date.UTC(2026, 10, 19, 8, 0, 0);
  const otherTime = Date.UTC(2026, 10, 19, 11, 0, 0);
  const localId = randomUUID();
  const remoteId = medicationLogId(prescriptionId, scheduledTime);
  const unrelatedId = medicationLogId(otherPrescriptionId, otherTime);
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });

  await f.database.write(() =>
    f.database.get('medication_logs').create((record) => {
      record._raw.id = localId;
      record.prescriptionId = prescriptionId;
      record.caregiverId = 'local';
      record.scheduledTime = new Date(scheduledTime);
      record.administeredAt = new Date(scheduledTime + 1_000);
      record.status = 'ADMINISTERED';
      record.exceptionReason = null;
    }),
  );

  const remote = logRecord(remoteId, prescriptionId, scheduledTime, { caregiver_id: 'remote' });
  const unrelated = logRecord(unrelatedId, otherPrescriptionId, otherTime, {
    caregiver_id: 'other',
  });
  const merged = await f.reconcile({
    medication_logs: {
      created: [remote, unrelated],
      updated: [],
      deleted: [],
    },
  });

  assert.deepEqual(new Set(merged.medication_logs.deleted), new Set([localId]));
  const upsertIds = merged.medication_logs.updated.map((row) => row.id).sort();
  assert.deepEqual(upsertIds, [remoteId, unrelatedId].sort());
  assert.equal(
    merged.medication_logs.updated.find((row) => row.id === remoteId).caregiver_id,
    'remote',
  );
});

test('reconcile preserves legitimate remote soft-delete over local provisional', async () => {
  const prescriptionId = randomUUID();
  const scheduledTime = Date.UTC(2026, 10, 19, 8, 30, 0);
  const localId = randomUUID();
  const remoteId = medicationLogId(prescriptionId, scheduledTime);
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });

  await f.database.write(() =>
    f.database.get('medication_logs').create((record) => {
      record._raw.id = localId;
      record.prescriptionId = prescriptionId;
      record.caregiverId = 'local';
      record.scheduledTime = new Date(scheduledTime);
      record.administeredAt = new Date(scheduledTime + 1_000);
      record.status = 'ADMINISTERED';
      record.exceptionReason = null;
    }),
  );

  // Remote row body + its id in deleted: use logical identity to drop provisional,
  // but never let the remote row survive its own tombstone.
  const merged = await f.reconcile({
    medication_logs: {
      created: [logRecord(remoteId, prescriptionId, scheduledTime)],
      updated: [],
      deleted: [remoteId],
    },
  });

  assert.ok(merged.medication_logs.deleted.includes(remoteId));
  assert.ok(merged.medication_logs.deleted.includes(localId));
  assert.equal(
    merged.medication_logs.updated.some((row) => row.id === remoteId),
    false,
  );

  // Delete-only pull without a row body must not invent a logical match.
  const deleteOnly = await f.reconcile({
    medication_logs: {
      created: [],
      updated: [],
      deleted: [remoteId],
    },
  });
  assert.deepEqual(deleteOnly.medication_logs.deleted, [remoteId]);
  assert.equal(deleteOnly.medication_logs.updated.length, 0);
});

test('conflictResolver clears local _changed for same-id medication_logs', () => {
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });
  const id = randomUUID();
  const local = {
    id,
    caregiver_id: 'stale-local',
    _status: 'updated',
    _changed: 'caregiver_id,administered_at',
  };
  const remote = {
    id,
    caregiver_id: 'canonical-remote',
    administered_at: 1,
    _status: 'updated',
    _changed: 'caregiver_id',
  };
  const resolved = f.conflictResolver('medication_logs', local, remote, { ...local });
  assert.equal(resolved.id, id);
  assert.equal(resolved.caregiver_id, 'canonical-remote');
  assert.equal(resolved._status, 'synced');
  assert.equal(resolved._changed, '');
});

test('409 DOSE_ALREADY_RECORDED with different canonical id preserves remote and drops local provisional', async () => {
  const prescriptionId = randomUUID();
  const scheduledTime = Date.UTC(2026, 10, 19, 9, 0, 0);
  const localId = medicationLogId(prescriptionId, scheduledTime);
  const remoteId = randomUUID();
  const canonical = logRecord(remoteId, prescriptionId, scheduledTime, {
    caregiver_id: 'first-writer',
    administered_at: scheduledTime + 5_000,
    updated_at: scheduledTime + 5_000,
  });

  let pulls = 0;
  let pushes = 0;
  const f = fixture({
    pullSync: async () => {
      pulls += 1;
      return {
        changes: {
          medication_logs:
            pulls >= 2
              ? { created: [], updated: [canonical], deleted: [] }
              : { created: [], updated: [], deleted: [] },
        },
        timestamp: Date.now(),
      };
    },
    pushSync: async () => {
      pushes += 1;
      if (pushes > 1) {
        return;
      }
      throw new ApiError('Conflicto', {
        status: 409,
        details: {
          conflicts: [
            {
              table: 'medication_logs',
              id: localId,
              deleted: false,
              reason: 'DOSE_ALREADY_RECORDED',
              canonical,
            },
          ],
        },
      });
    },
  });

  await f.database.write(() =>
    f.database.get('medication_logs').create((record) => {
      record._raw.id = localId;
      record.prescriptionId = prescriptionId;
      record.caregiverId = 'elderly-user';
      record.scheduledTime = new Date(scheduledTime);
      record.administeredAt = new Date(scheduledTime + 1_000);
      record.status = 'ADMINISTERED';
      record.exceptionReason = null;
    }),
  );
  // Force a real local dirty row so push includes it.
  await f.database.write(async () => {
    const row = await f.database.get('medication_logs').find(localId);
    await row.update((record) => {
      record.caregiverId = 'elderly-user-retry';
    });
  });
  const dirty = await f.database.get('medication_logs').find(localId);
  assert.ok(String(dirty._raw._changed || '').length > 0);

  await f.sync();

  const rows = await f.database.get('medication_logs').query().fetch();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, remoteId);
  assert.equal(rows[0].caregiverId, 'first-writer');
});

test('409 same-id with newer pull wins; inject does not revive pull delete', () => {
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });
  const id = randomUUID();
  const older = logRecord(id, randomUUID(), Date.UTC(2026, 10, 19, 12, 0, 0), {
    caregiver_id: 'canonical-409',
    updated_at: 100,
  });
  const newer = logRecord(id, older.prescription_id, older.scheduled_time, {
    caregiver_id: 'pull-newer',
    updated_at: 200,
  });
  const pending = new Map([
    [id, { record: older, provisionalId: null, reason: 'DOSE_ALREADY_RECORDED' }],
  ]);

  const withNewer = f.inject(
    { medication_logs: { created: [], updated: [newer], deleted: [] } },
    pending,
    { scopeStillValid: true },
  );
  assert.equal(withNewer.medication_logs.updated[0].caregiver_id, 'pull-newer');

  const withDelete = f.inject(
    { medication_logs: { created: [], updated: [], deleted: [id] } },
    pending,
    { scopeStillValid: true },
  );
  assert.deepEqual(withDelete.medication_logs.deleted, [id]);
  assert.equal(withDelete.medication_logs.updated.length, 0);
});

test('terminal 409 delete includes provisional id and keeps scoped notice', () => {
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });
  f.clearNotices();
  const provisionalId = randomUUID();
  const remoteDeletes = new Map();
  const pending = new Map();
  f.collectConflicts(
    [
      {
        table: 'medication_logs',
        id: provisionalId,
        deleted: true,
        reason: 'DOSE_NO_LONGER_SCHEDULED',
      },
    ],
    remoteDeletes,
    pending,
    { userId: 'user-a', elderlyId: 'elderly-a' },
  );
  assert.ok(remoteDeletes.get('medication_logs').has(provisionalId));
  const notices = f.getNotices();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].userId, 'user-a');
  assert.equal(notices[0].elderlyId, 'elderly-a');
  f.clearNotices();
  assert.equal(f.getNotices().length, 0);
});

test('inject with invalid scope still drops provisional ids without reintroducing canonical', () => {
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {},
  });
  const provisionalId = randomUUID();
  const canonicalId = randomUUID();
  const canonical = logRecord(canonicalId, randomUUID(), Date.UTC(2026, 10, 19, 13, 0, 0));
  const pending = new Map([
    [canonicalId, { record: canonical, provisionalId, reason: 'DOSE_ALREADY_RECORDED' }],
  ]);
  const merged = f.inject({ medication_logs: { created: [], updated: [], deleted: [] } }, pending, {
    scopeStillValid: false,
  });
  assert.deepEqual(merged.medication_logs.deleted, [provisionalId]);
  assert.equal(merged.medication_logs.updated.length, 0);
});
