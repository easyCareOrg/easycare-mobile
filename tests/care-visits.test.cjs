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
        const changes = { care_shifts: EMPTY, ...response.changes };
        return { ...response, changes };
      },
      pushSync: endpoints.pushSync ?? (async () => {}),
    },
    '@/api/errors': { ApiError, isApiError: (e) => e instanceof ApiError },
  });
  return {
    database,
    sync: load('src/database/sync.ts').syncDatabase,
    meta: load('src/database/careVisitsSyncMeta.ts'),
    setScope: load('src/database/sync.ts').setCareShiftsSyncScopeProvider,
  };
}

test('omitted care_visits on pull does not mark visits as downloaded', async () => {
  const userId = randomUUID();
  const elderlyId = randomUUID();
  const f = fixture({
    pullSync: async () => ({
      changes: { care_shifts: EMPTY },
      timestamp: Date.now(),
    }),
  });
  f.setScope(() => ({ userId, elderlyIds: [elderlyId] }));
  await f.sync();
  assert.equal(await f.meta.hasBootstrappedCareVisits(), false);
  assert.equal(await f.meta.hasHydratedCareVisits(), false);
  assert.equal(await f.meta.loadCareVisitsLastSyncedAt(userId, elderlyId), null);
});

test('legacy omit settles then recovers with visits snapshot when server upgrades', async () => {
  const userId = randomUUID();
  const elderlyId = randomUUID();
  const visitId = randomUUID();
  const pullArgs = [];
  let includeVisits = false;
  const f = fixture({
    pullSync: async (lastPulledAt) => {
      pullArgs.push({ lastPulledAt });
      if (!includeVisits) {
        return { changes: { care_shifts: EMPTY }, timestamp: Date.now() };
      }
      if (lastPulledAt == null) {
        return {
          changes: {
            care_visits: {
              created: [
                {
                  id: visitId,
                  elderly_id: elderlyId,
                  visit_date: '2026-11-19',
                  start_time: '09:00',
                  title: 'Histórica',
                  professional_name: 'Dra. Ruiz',
                  specialty: 'Cardiología',
                  created_at: 1,
                  updated_at: 1,
                },
              ],
              updated: [],
              deleted: [],
            },
          },
          timestamp: 1000,
        };
      }
      return {
        changes: {
          care_visits: {
            created: [],
            updated: [
              {
                id: visitId,
                elderly_id: elderlyId,
                visit_date: '2026-11-19',
                start_time: '09:15',
                title: 'Incremental',
                professional_name: 'Dra. Ruiz',
                specialty: 'Cardiología',
                created_at: 1,
                updated_at: 2,
              },
            ],
            deleted: [],
          },
        },
        timestamp: 2000,
      };
    },
  });
  f.setScope(() => ({ userId, elderlyIds: [elderlyId] }));

  // Establish cursor + care_shifts bootstrap without visits.
  await f.sync();
  assert.equal(await f.meta.hasBootstrappedCareVisits(), false);

  // Dual-pull probe observes omit → settle bootstrap without claiming a download.
  const pullsBeforeOmitSettle = pullArgs.length;
  await f.sync();
  assert.equal(pullArgs.length, pullsBeforeOmitSettle + 2);
  assert.equal(await f.meta.hasBootstrappedCareVisits(), true);
  assert.equal(await f.meta.hasHydratedCareVisits(), false);
  assert.equal(await f.meta.loadCareVisitsLastSyncedAt(userId, elderlyId), null);

  // After omit settle, keep a single incremental pull.
  const pullsAfterSettle = pullArgs.length;
  await f.sync();
  assert.equal(pullArgs.length, pullsAfterSettle + 1);
  assert.notEqual(pullArgs[pullsAfterSettle].lastPulledAt, null);

  // Server upgrade: incremental mentions visits → snapshot once, keep incremental cursor.
  includeVisits = true;
  const pullsBeforeUpgrade = pullArgs.length;
  await f.sync();
  assert.equal(pullArgs.length, pullsBeforeUpgrade + 2);
  assert.notEqual(pullArgs[pullsBeforeUpgrade].lastPulledAt, null);
  assert.equal(pullArgs[pullsBeforeUpgrade + 1].lastPulledAt, null);
  assert.equal(await f.meta.hasHydratedCareVisits(), true);
  assert.equal(typeof (await f.meta.loadCareVisitsLastSyncedAt(userId, elderlyId)), 'number');
  const visit = await f.database.get('care_visits').find(visitId);
  // Incremental wins over snapshot for the same id.
  assert.equal(visit.title, 'Incremental');
  assert.equal(visit.startTime, '09:15');
});

test('care_visits pull applies creates, updates and tombstones and stamps scope meta', async () => {
  const userId = randomUUID();
  const elderlyId = randomUUID();
  const visitId = randomUUID();
  let pull = 0;
  const f = fixture({
    pullSync: async () => {
      pull += 1;
      if (pull === 1) {
        return {
          changes: {
            care_visits: {
              created: [
                {
                  id: visitId,
                  elderly_id: elderlyId,
                  visit_date: '2026-11-19',
                  start_time: '11:00',
                  title: 'Revisión',
                  professional_name: 'Dra. López',
                  specialty: 'Geriatría',
                  created_at: 1,
                  updated_at: 1,
                },
              ],
              updated: [],
              deleted: [],
            },
          },
          timestamp: 100,
        };
      }
      return {
        changes: {
          care_visits: {
            created: [],
            updated: [
              {
                id: visitId,
                elderly_id: elderlyId,
                visit_date: '2026-11-19',
                start_time: '11:30',
                title: 'Revisión actualizada',
                professional_name: null,
                specialty: 'Geriatría',
                created_at: 1,
                updated_at: 2,
              },
            ],
            deleted: [],
          },
        },
        timestamp: 200,
      };
    },
  });
  f.setScope(() => ({ userId, elderlyIds: [elderlyId] }));
  await f.sync();
  let visit = await f.database.get('care_visits').find(visitId);
  assert.equal(visit.title, 'Revisión');
  assert.equal(visit.startTime, '11:00');
  assert.equal(await f.meta.hasBootstrappedCareVisits(), true);
  assert.ok(await f.meta.loadCareVisitsLastSyncedAt(userId, elderlyId));

  await f.sync();
  visit = await f.database.get('care_visits').find(visitId);
  assert.equal(visit.title, 'Revisión actualizada');
  assert.equal(visit.startTime, '11:30');
  assert.equal(visit.professionalName, null);

  const f2 = fixture({
    pullSync: async () => ({
      changes: {
        care_visits: { created: [], updated: [], deleted: [visitId] },
      },
      timestamp: 300,
    }),
  });
  // Separate DB: verify tombstone path on a seeded row.
  await f2.database.write(() =>
    f2.database.get('care_visits').create((row) => {
      row._raw.id = visitId;
      row.elderlyId = elderlyId;
      row.visitDate = '2026-11-19';
      row.startTime = '11:30';
      row.title = 'Revisión actualizada';
      row.professionalName = null;
      row.specialty = 'Geriatría';
    }),
  );
  f2.setScope(() => ({ userId, elderlyIds: [elderlyId] }));
  await f2.sync();
  assert.equal(await f2.database.get('care_visits').query().fetchCount(), 0);
});
