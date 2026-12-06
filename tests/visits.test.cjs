const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const visits = loadTypescript('src/domain/visits.ts');

const TODAY = '2026-12-01';

function draft(overrides = {}) {
  return {
    title: 'Revisión Cardiología',
    professional: 'Dra. Laura Vega · Cardiología',
    modality: 'EXTERNAL',
    visitDate: '2026-12-15',
    startTime: '10:00',
    endTime: '11:30',
    location: 'Hospital Clínico, Planta 2',
    attendeeId: 'user-caregiver',
    notes: 'Llevar registro de tensiones',
    ...overrides,
  };
}

test('PA solape: 11:00-12:00 the same day warns about "Revisión Cardiología (10:00 - 11:30)"', () => {
  const existing = [
    {
      id: 'v1',
      title: 'Revisión Cardiología',
      visitDate: '2026-12-15',
      startTime: '10:00',
      endTime: '11:30',
    },
    { id: 'v2', title: 'Podólogo', visitDate: '2026-12-16', startTime: '11:00', endTime: '12:00' },
  ];
  const overlaps = visits.findOverlappingVisits(
    { visitDate: '2026-12-15', startTime: '11:00', endTime: '12:00' },
    existing,
    null,
  );
  assert.deepEqual(
    overlaps.map((visit) => visit.id),
    ['v1'],
  );
  assert.equal(
    visits.formatOverlapWarning(overlaps),
    'La visita se solapa en horario con "Revisión Cardiología (10:00 - 11:30)".',
  );
});

test('touching ranges and the visit being edited do not overlap', () => {
  const existing = [
    { id: 'v1', title: 'A', visitDate: '2026-12-15', startTime: '10:00', endTime: '11:30' },
  ];
  const slot = { visitDate: '2026-12-15', startTime: '11:30', endTime: '12:00' };
  assert.equal(visits.findOverlappingVisits(slot, existing, null).length, 0);
  const same = { visitDate: '2026-12-15', startTime: '10:30', endTime: '11:00' };
  assert.equal(visits.findOverlappingVisits(same, existing, 'v1').length, 0);
  assert.equal(visits.formatOverlapWarning([]), null);
});

test('home modality fixes the address as "Domicilio habitual"', () => {
  const normalized = visits.normalizeVisitInput(
    draft({ modality: 'HOME', location: 'Calle Falsa 123', title: '  Fisioterapeuta ' }),
  );
  assert.equal(normalized.location, 'Domicilio habitual');
  assert.equal(normalized.title, 'Fisioterapeuta');
  assert.equal(
    visits.validateVisitInput(draft({ modality: 'HOME', location: null }), { today: TODAY }),
    null,
  );
});

test('external visits require an address; blanks become null', () => {
  assert.match(
    visits.validateVisitInput(draft({ location: '   ' }), { today: TODAY }),
    /obligatorio en las visitas externas/,
  );
  const normalized = visits.normalizeVisitInput(draft({ professional: '  ', notes: '' }));
  assert.equal(normalized.professional, null);
  assert.equal(normalized.notes, null);
});

test('validation: title, end after start, attendee and past dates', () => {
  assert.equal(visits.validateVisitInput(draft(), { today: TODAY }), null);
  assert.match(visits.validateVisitInput(draft({ title: ' ' }), { today: TODAY }), /título/);
  assert.match(
    visits.validateVisitInput(draft({ startTime: '11:30', endTime: '10:00' }), { today: TODAY }),
    /posterior/,
  );
  assert.match(
    visits.validateVisitInput(draft({ endTime: '10:00' }), { today: TODAY }),
    /posterior/,
  );
  assert.match(visits.validateVisitInput(draft({ attendeeId: '' }), { today: TODAY }), /encargada/);
  assert.match(
    visits.validateVisitInput(draft({ visitDate: '2026-11-30' }), { today: TODAY }),
    /anterior a hoy/,
  );
  // Editing a past visit without changing its date is allowed.
  assert.equal(
    visits.validateVisitInput(draft({ visitDate: '2026-11-30' }), {
      today: TODAY,
      originalDate: '2026-11-30',
    }),
    null,
  );
  assert.match(
    visits.validateVisitInput(draft({ visitDate: '2026-02-30' }), { today: TODAY }),
    /fecha válida/,
  );
});

test('only upcoming visits, in chronological order', () => {
  const list = [
    { id: 'late', title: 'B', visitDate: '2026-12-03', startTime: '09:00', endTime: '10:00' },
    { id: 'past', title: 'A', visitDate: '2026-11-30', startTime: '09:00', endTime: '10:00' },
    { id: 'today-done', title: 'C', visitDate: TODAY, startTime: '08:00', endTime: '09:00' },
    { id: 'today-next', title: 'D', visitDate: TODAY, startTime: '12:00', endTime: '13:00' },
    { id: 'early', title: 'E', visitDate: '2026-12-03', startTime: '08:00', endTime: '08:30' },
  ];
  assert.deepEqual(
    visits.upcomingVisits(list, TODAY, '10:15').map((visit) => visit.id),
    ['today-next', 'early', 'late'],
  );
});

test('missing optional fields show "No indicado"', () => {
  assert.equal(visits.displayOrNotIndicated(null), 'No indicado');
  assert.equal(visits.displayOrNotIndicated('  '), 'No indicado');
  assert.equal(visits.displayOrNotIndicated('Dra. Vega'), 'Dra. Vega');
  assert.equal(visits.formatAttendee(null), 'No indicado');
  assert.equal(
    visits.formatAttendee({ fullName: 'Ana Pérez', roles: ['CAREGIVER'] }),
    'Ana Pérez · Cuidador',
  );
  assert.equal(
    visits.formatAttendee({ fullName: 'Luis', roles: ['CAREGIVER', 'FAMILY_COORDINATOR'] }),
    'Luis · Familiar',
  );
});

test('presentation helpers match the mockups', () => {
  assert.deepEqual(visits.formatVisitDateBlock('2026-11-04'), {
    month: 'NOV',
    day: '4',
    weekday: 'MIÉ',
  });
  assert.equal(visits.formatVisitLongDate('2026-11-04', '2026-11-01'), 'miércoles, 4 de noviembre');
  assert.equal(
    visits.formatVisitLongDate('2027-01-08', '2026-11-01'),
    'viernes, 8 de enero de 2027',
  );
  assert.equal(visits.formatModality('HOME'), 'En el domicilio');
  assert.equal(visits.formatModality('EXTERNAL'), 'Externa');

  const now = new Date(2026, 10, 18, 18, 0);
  assert.equal(visits.formatLastUpdate(new Date(2026, 10, 18, 9, 42).getTime(), now), 'Hoy, 09:42');
  assert.equal(
    visits.formatLastUpdate(new Date(2026, 10, 17, 21, 5).getTime(), now),
    'Ayer, 21:05',
  );
  assert.equal(visits.formatLastUpdate(new Date(2026, 10, 4, 7, 0).getTime(), now), '4 nov, 07:00');
});

// --- Offline-first sync of the visits table -------------------------------------------------

const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { createTypescriptLoader } = require('./load-typescript.cjs');

function visitsSyncFixture(pullSyncImpl, pushSyncImpl = async () => {}) {
  const schema = loadTypescript('src/database/schema.ts').default;
  const migrations = loadTypescript('src/database/migrations.ts').default;
  const models = loadTypescript('src/database/models/index.ts');
  const { ApiError } = loadTypescript('src/api/errors.ts');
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
    '@/api/endpoints/sync': { pullSync: pullSyncImpl, pushSync: pushSyncImpl },
    '@/api/errors': { ApiError, isApiError: (error) => error instanceof ApiError },
  });
  return {
    database,
    sync: load('src/database/sync.ts'),
    meta: load('src/database/tableSyncMeta.ts'),
  };
}

const EMPTY = { created: [], updated: [], deleted: [] };

function remoteVisit(id, elderlyId, overrides = {}) {
  return {
    id,
    elderly_id: elderlyId,
    title: 'Revisión Cardiología',
    professional: null,
    modality: 'EXTERNAL',
    visit_date: '2026-12-15',
    start_time: '10:00',
    end_time: '11:30',
    location: 'Hospital Clínico, Planta 2',
    attendee_id: randomUUID(),
    notes: null,
    created_at: 1000,
    updated_at: 1000,
    ...overrides,
  };
}

test('upgraded device downloads historical visits once and stamps its last update', async () => {
  const userId = randomUUID();
  const elderlyId = randomUUID();
  const historicalId = randomUUID();
  const pulls = [];
  let serverHasVisits = false;

  const f = visitsSyncFixture(async (lastPulledAt) => {
    pulls.push(lastPulledAt);
    const changes = { care_shifts: EMPTY, time_entries: EMPTY, pantry_items: EMPTY };
    if (serverHasVisits) {
      changes.visits =
        lastPulledAt == null
          ? { created: [remoteVisit(historicalId, elderlyId)], updated: [], deleted: [] }
          : EMPTY;
    }
    return { changes, timestamp: Date.now() };
  });
  f.sync.setTableSyncScopeProvider(() => ({ userId, elderlyIds: [elderlyId] }));

  // Old backend (no visits table): never marked, so the screen keeps "Aún no hay datos".
  await f.sync.syncDatabase();
  assert.equal(await f.meta.hasBootstrappedTable('visits'), false);
  assert.equal(await f.meta.loadTableLastSyncedAt('visits', userId, elderlyId), null);

  // Backend updated: the next sync with a cursor pulls a snapshot + the incremental changes.
  serverHasVisits = true;
  const before = pulls.length;
  await f.sync.syncDatabase();
  assert.equal(pulls.length, before + 2);
  assert.equal(pulls[before], null);
  assert.equal(await f.meta.hasBootstrappedTable('visits'), true);
  assert.equal(typeof (await f.meta.loadTableLastSyncedAt('visits', userId, elderlyId)), 'number');
  const stored = await f.database.get('visits').find(historicalId);
  assert.equal(stored.title, 'Revisión Cardiología');
  assert.equal(stored._raw._status, 'synced');

  // Once bootstrapped, later syncs are a single incremental pull.
  const afterBootstrap = pulls.length;
  await f.sync.syncDatabase();
  assert.equal(pulls.length, afterBootstrap + 1);
});

test('an offline visit stays pending until the push succeeds, then the flag clears', async () => {
  const elderlyId = randomUUID();
  const visitId = randomUUID();
  let online = false;
  const pushed = [];
  const f = visitsSyncFixture(
    async () => {
      if (!online) throw new Error('Network request failed');
      return {
        changes: { care_shifts: EMPTY, time_entries: EMPTY, visits: EMPTY, pantry_items: EMPTY },
        timestamp: Date.now(),
      };
    },
    async (changes) => {
      pushed.push(changes);
    },
  );
  const { isVisitPendingSync } = createTypescriptLoader({
    '../index': { database: f.database },
    './index': { database: f.database },
  })('src/database/repositories/visits.ts');

  await f.database.write(() =>
    f.database.get('visits').create((row) => {
      row._raw.id = visitId;
      row.elderlyId = elderlyId;
      row.title = 'Fisioterapeuta';
      row.professional = null;
      row.modality = 'HOME';
      row.visitDate = '2026-12-20';
      row.startTime = '17:00';
      row.endTime = '18:00';
      row.location = 'Domicilio habitual';
      row.attendeeId = randomUUID();
      row.notes = null;
    }),
  );
  const local = await f.database.get('visits').find(visitId);
  assert.equal(isVisitPendingSync(local), true);

  await assert.rejects(f.sync.syncDatabase(), /Network request failed/);
  assert.equal(isVisitPendingSync(await f.database.get('visits').find(visitId)), true);

  online = true;
  await f.sync.syncDatabase();
  assert.equal(pushed.length, 1);
  const sent = [...(pushed[0].visits.created ?? []), ...(pushed[0].visits.updated ?? [])];
  assert.equal(sent.length, 1);
  assert.equal(sent[0].location, 'Domicilio habitual');
  assert.equal(isVisitPendingSync(await f.database.get('visits').find(visitId)), false);
});

test('findVisitsWithInactiveAttendee holds only attendees whose membership rows are all inactive', () => {
  const memberships = [
    { elderlyId: 'e1', userId: 'coord', status: 'ACTIVE', roles: ['FAMILY_COORDINATOR'] },
    { elderlyId: 'e1', userId: 'revoked', status: 'REVOKED', roles: ['CAREGIVER'] },
    { elderlyId: 'e1', userId: 'inactive', status: 'INACTIVE', roles: ['CAREGIVER'] },
  ];
  const held = visits.findVisitsWithInactiveAttendee(
    [
      { id: 'ok', elderlyId: 'e1', attendeeId: 'coord' },
      { id: 'revoked', elderlyId: 'e1', attendeeId: 'revoked' },
      { id: 'inactive', elderlyId: 'e1', attendeeId: 'inactive' },
      // No membership rows for this user: legacy fallback on the server decides.
      { id: 'legacy-member', elderlyId: 'e1', attendeeId: 'legacy' },
      { id: 'unknown-circle', elderlyId: 'e2', attendeeId: 'x' },
    ],
    memberships,
  );
  assert.deepEqual(held, ['revoked', 'inactive']);
});

test('a visit whose attendee was revoked is held locally while the rest of the push goes through', async () => {
  const elderlyId = randomUUID();
  const coordinatorId = randomUUID();
  const revokedId = randomUUID();
  const heldVisitId = randomUUID();
  const okVisitId = randomUUID();
  const pushed = [];
  const f = visitsSyncFixture(
    async () => ({
      changes: { care_shifts: EMPTY, time_entries: EMPTY, visits: EMPTY, pantry_items: EMPTY },
      timestamp: Date.now(),
    }),
    async (changes) => {
      pushed.push(changes);
    },
  );
  const { isVisitPendingSync } = createTypescriptLoader({
    '../index': { database: f.database },
    './index': { database: f.database },
  })('src/database/repositories/visits.ts');

  // Memberships as just pulled from the server: the caregiver was revoked meanwhile.
  await f.database.write(async () => {
    const memberships = f.database.get('care_memberships');
    await memberships.create((row) => {
      row._raw._status = 'synced';
      row._raw.elderly_id = elderlyId;
      row._raw.user_id = coordinatorId;
      row._raw.roles = '["FAMILY_COORDINATOR"]';
      row._raw.status = 'ACTIVE';
    });
    await memberships.create((row) => {
      row._raw._status = 'synced';
      row._raw.elderly_id = elderlyId;
      row._raw.user_id = revokedId;
      row._raw.roles = '["CAREGIVER"]';
      row._raw.status = 'REVOKED';
    });
    for (const [id, attendeeId] of [
      [heldVisitId, revokedId],
      [okVisitId, coordinatorId],
    ]) {
      await f.database.get('visits').create((row) => {
        row._raw.id = id;
        row.elderlyId = elderlyId;
        row.title = 'Visita';
        row.professional = null;
        row.modality = 'HOME';
        row.visitDate = '2026-12-20';
        row.startTime = '17:00';
        row.endTime = '18:00';
        row.location = 'Domicilio habitual';
        row.attendeeId = attendeeId;
        row.notes = null;
      });
    }
  });

  await f.sync.syncDatabase();
  const sentIds = [...(pushed[0].visits.created ?? []), ...(pushed[0].visits.updated ?? [])].map(
    (record) => record.id,
  );
  assert.deepEqual(sentIds, [okVisitId]);
  assert.equal(isVisitPendingSync(await f.database.get('visits').find(okVisitId)), false);
  assert.equal(isVisitPendingSync(await f.database.get('visits').find(heldVisitId)), true);

  // The coordinator picks an active attendee: the next sync sends it.
  await f.database.write(async () => {
    const held = await f.database.get('visits').find(heldVisitId);
    await held.update((row) => {
      row.attendeeId = coordinatorId;
    });
  });
  await f.sync.syncDatabase();
  const resent = [...(pushed[1].visits.created ?? []), ...(pushed[1].visits.updated ?? [])];
  assert.deepEqual(
    resent.map((record) => record.id),
    [heldVisitId],
  );
  assert.equal(isVisitPendingSync(await f.database.get('visits').find(heldVisitId)), false);
});
