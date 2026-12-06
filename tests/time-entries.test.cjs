const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');

const { schema } = loadTypescript('src/database/schema.ts');
const migrationsModule = loadTypescript('src/database/migrations.ts');
const models = loadTypescript('src/database/models/index.ts');
const domain = loadTypescript('src/domain/timeEntries.ts');
const { ApiError } = loadTypescript('src/api/errors.ts');
const { SessionManager } = loadTypescript('src/auth/SessionManager.ts');

function createDatabase() {
  return new Database({
    adapter: new Loki({
      schema,
      migrations: migrationsModule.default,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
}

function createRepoFixture() {
  const database = createDatabase();
  const localWrites = createTypescriptLoader({
    './index': { database },
    '@/i18n/core': { t: (k) => k },
  })('src/database/localWrites.ts');
  localWrites.setLocalWritesEnabled(true);

  const scope = createTypescriptLoader({
    './index': { database },
  })('src/database/scope.ts');

  const repo = createTypescriptLoader({
    '../index': { database },
    '../ids': { newUuid: () => randomUUID() },
    '../localWrites': localWrites,
    '../scope': scope,
    '@/domain/timeEntries': domain,
    '@/i18n/core': { t: (k) => k },
  })('src/database/repositories/timeEntries.ts');

  return { database, localWrites, repo };
}

test('schema v18 defines time_entries without forcing sync table reset', () => {
  const migrations = migrationsModule.default;
  assert.equal(schema.version, 18);
  assert.equal(migrations.maxVersion, 18);
  assert.ok(schema.tables.time_entries);
  assert.ok(schema.tables.time_entries.columns.elderly_id);
  assert.ok(schema.tables.time_entries.columns.caregiver_id);
  assert.ok(schema.tables.time_entries.columns.clock_in_at);
  assert.ok(schema.tables.time_entries.columns.clock_out_at);
  assert.ok(schema.tables.time_entries.columns.status);
  assert.ok(schema.tables.time_entries.columns.correction_reason);
  assert.ok(schema.tables.time_entries.columns.corrected_at);
  assert.match(
    migrationsModule.TIME_ENTRIES_V18_IF_NOT_EXISTS_SQL,
    /create table if not exists "time_entries"/,
  );

  const getSyncChanges = require('@nozbe/watermelondb/Schema/migrations/getSyncChanges').default;
  assert.deepEqual(getSyncChanges(migrations, 11, migrations.maxVersion).tables, []);
});

test('domain computes real elapsed duration across midnight and DST transitions', () => {
  // Spring forward 2026-03-29 in Europe/Madrid (UTC+1 -> UTC+2): 01:30 CET to 03:30 CEST = 1h.
  const springIn = Date.UTC(2026, 2, 29, 0, 30, 0);
  const springOut = Date.UTC(2026, 2, 29, 1, 30, 0);
  assert.equal(domain.computeDurationMs(springIn, springOut), 3_600_000);
  assert.equal(domain.formatDurationCompact(domain.computeDurationMs(springIn, springOut)), '1 h');

  // Autumn fallback 2026-10-25 in Europe/Madrid (UTC+2 -> UTC+1): 01:30 CEST to 03:30 CET = 3h.
  const autumnIn = Date.UTC(2026, 9, 24, 23, 30, 0);
  const autumnOut = Date.UTC(2026, 9, 25, 2, 30, 0);
  assert.equal(domain.computeDurationMs(autumnIn, autumnOut), 3 * 3_600_000);
  assert.equal(domain.formatDurationCompact(domain.computeDurationMs(autumnIn, autumnOut)), '3 h');

  // Timer formatting supports > 24h without wrapping.
  assert.equal(domain.formatElapsedTimer((25 * 3600 + 65) * 1000), '25:01:05');

  // Midnight crossing detection uses local calendar days.
  const beforeMidnight = new Date(2026, 10, 10, 23, 45, 0).getTime();
  const afterMidnight = new Date(2026, 10, 11, 1, 15, 0).getTime();
  assert.equal(domain.crossesLocalMidnight(beforeMidnight, afterMidnight), true);
  assert.equal(domain.computeDurationMs(beforeMidnight, afterMidnight), 90 * 60_000);
});

test('overdue detection and correction validation enforce 12h boundary and inputs', () => {
  const clockInAt = 1_760_000_000_000;
  const exactly12h = clockInAt + domain.OVERDUE_OPEN_MS;
  const over12h = exactly12h + 1;

  assert.equal(domain.isOverdueOpenEntry({ status: 'OPEN', clockInAt }, exactly12h), false);
  assert.equal(domain.isOverdueOpenEntry({ status: 'OPEN', clockInAt }, over12h), true);
  assert.equal(domain.isOverdueOpenEntry({ status: 'CLOSED', clockInAt }, over12h), false);
  assert.equal(domain.isOverdueOpenEntry({ status: 'CORRECTED', clockInAt }, over12h), false);

  const openEntry = { status: 'OPEN', clockInAt };
  assert.equal(
    domain.validateCorrectionInput(openEntry, clockInAt + 3_600_000, 'Motivo', exactly12h),
    'NOT_OVERDUE',
  );
  assert.equal(
    domain.validateCorrectionInput(
      { status: 'CLOSED', clockInAt },
      clockInAt + 3_600_000,
      'Motivo',
      over12h,
    ),
    'NOT_OPEN',
  );
  assert.equal(
    domain.validateCorrectionInput(openEntry, clockInAt, 'Motivo', over12h),
    'CLOCK_OUT_BEFORE_IN',
  );
  assert.equal(
    domain.validateCorrectionInput(openEntry, over12h + 60_000, 'Motivo', over12h),
    'CLOCK_OUT_FUTURE',
  );
  assert.equal(
    domain.validateCorrectionInput(openEntry, clockInAt + 3_600_000, '   ', over12h),
    'REASON_REQUIRED',
  );
  assert.equal(
    domain.validateCorrectionInput(openEntry, clockInAt + 3_600_000, 'x'.repeat(501), over12h),
    'REASON_TOO_LONG',
  );
  assert.equal(
    domain.validateCorrectionInput(
      openEntry,
      clockInAt + 4 * 3_600_000,
      'Olvidé fichar salida',
      over12h,
    ),
    null,
  );
});

test('day grouping, week/month totals, and care hours filtering exclude OPEN from totals', () => {
  // Reference date: Wednesday 2026-12-02 (same ISO week: Mon 2026-11-30 .. Sun 2026-12-06; month: Dec 2026).
  const ref = new Date(2026, 11, 2, 12, 0, 0);
  const dec1In = new Date(2026, 11, 1, 9, 0, 0).getTime();
  const dec1Out = new Date(2026, 11, 1, 11, 0, 0).getTime(); // 2h in week & month
  const nov30In = new Date(2026, 10, 30, 8, 0, 0).getTime();
  const nov30Out = new Date(2026, 10, 30, 9, 0, 0).getTime(); // 1h in ISO week, NOT Dec month
  const dec2OpenIn = new Date(2026, 11, 2, 10, 0, 0).getTime(); // OPEN in week & month

  const entries = [
    {
      id: '1',
      elderlyId: 'e1',
      caregiverId: 'cg1',
      clockInAt: dec1In,
      clockOutAt: dec1Out,
      status: 'CLOSED',
      correctionReason: null,
      correctedAt: null,
      isPendingSync: false,
    },
    {
      id: '2',
      elderlyId: 'e1',
      caregiverId: 'cg2',
      clockInAt: nov30In,
      clockOutAt: nov30Out,
      status: 'CORRECTED',
      correctionReason: 'Olvido',
      correctedAt: nov30Out + 13 * 3_600_000,
      isPendingSync: true,
    },
    {
      id: '3',
      elderlyId: 'e1',
      caregiverId: 'cg1',
      clockInAt: dec2OpenIn,
      clockOutAt: null,
      status: 'OPEN',
      correctionReason: null,
      correctedAt: null,
      isPendingSync: true,
    },
  ];

  const grouped = domain.groupTimeEntriesByDay(entries);
  assert.deepEqual(
    grouped.map((g) => g.date),
    ['2026-12-02', '2026-12-01', '2026-11-30'],
  );
  assert.equal(grouped[0].hasOpen, true);
  assert.equal(grouped[0].totalMs, 0);

  const summary = domain.summarizeCaregiverPeriodTotals(entries, ref);
  assert.equal(summary.weekStartDate, '2026-11-30');
  assert.equal(summary.weekEndDate, '2026-12-06');
  assert.equal(summary.weekTotalMs, 3 * 3_600_000);
  assert.equal(summary.hasOpenInWeek, true);
  assert.equal(summary.monthTotalMs, 2 * 3_600_000);
  assert.equal(summary.hasOpenInMonth, true);

  const filteredByCaregiver = domain.filterCareHours(entries, { caregiverId: 'cg1' });
  assert.equal(filteredByCaregiver.rows.length, 2);
  assert.equal(filteredByCaregiver.totalMs, 2 * 3_600_000);
  assert.equal(filteredByCaregiver.openCount, 1);

  const filteredByDates = domain.filterCareHours(entries, {
    caregiverId: 'ALL',
    fromDate: '2026-12-01',
    toDate: '2026-12-01',
  });
  assert.deepEqual(
    filteredByDates.rows.map((r) => r.id),
    ['1'],
  );
  assert.equal(filteredByDates.totalMs, 2 * 3_600_000);
  assert.equal(filteredByDates.openCount, 0);
});

test('SessionManager increments signInCount only on explicit signIn, not restore', async () => {
  const user = {
    userId: 'u1',
    email: 'cg@test.local',
    firstName: 'Ana',
    lastName: 'Care',
    role: 'CAREGIVER',
    onboardingComplete: true,
  };
  let persisted = { token: 'tok', refreshToken: 'ref', user };
  const makeManager = () =>
    new SessionManager({
      readSession: async () => persisted,
      saveSession: async (token, nextUser, refreshToken = null) => {
        persisted = { token, refreshToken, user: nextUser };
      },
      clearSession: async () => {
        persisted = { token: null, refreshToken: null, user: null };
      },
      getOwner: async () => 'u1',
      setOwner: async () => {},
      setLocked: async () => {},
      isLocked: async () => false,
      countPending: async () => 0,
      pause: () => {},
      stop: () => {},
      stopAndWait: async () => {},
      resetDatabase: async () => {},
      allowWrites: () => {},
      confirmDiscard: async () => true,
    });

  const restored = makeManager();
  await restored.restore();
  assert.equal(restored.getSnapshot().phase, 'authenticated');
  assert.equal(restored.getSnapshot().signInCount, 0);

  persisted = { token: null, refreshToken: null, user: null };
  const fresh = makeManager();
  fresh.subscribe(() => {
    if (fresh.getSnapshot().phase !== 'authenticated') {
      queueMicrotask(fresh.screensHidden);
    }
  });
  await fresh.signIn({ accessToken: 'tok-2', refreshToken: 'ref-2', ...user });
  assert.equal(fresh.getSnapshot().signInCount, 1);
  await fresh.logout();
  assert.equal(fresh.getSnapshot().signInCount, 0);
  await fresh.signIn({ accessToken: 'tok-3', refreshToken: 'ref-3', ...user });
  assert.equal(fresh.getSnapshot().signInCount, 2);
});

test('repository enforces single OPEN entry across circles, active CAREGIVER role, and >12h correction', async () => {
  const f = createRepoFixture();
  const caregiverId = randomUUID();
  const elderly1 = randomUUID();
  const elderly2 = randomUUID();
  const coordOnlyElderly = randomUUID();
  const user = {
    userId: caregiverId,
    email: 'cg@test.local',
    firstName: 'Laura',
    lastName: 'Gomez',
    role: 'CAREGIVER',
    onboardingComplete: true,
  };

  await f.database.write(async () => {
    const memberships = f.database.get('care_memberships');
    await memberships.create((m) => {
      m._raw._status = 'synced';
      m.elderlyId = elderly1;
      m.userId = caregiverId;
      m.roles = '["CAREGIVER"]';
      m.status = 'ACTIVE';
    });
    await memberships.create((m) => {
      m._raw._status = 'synced';
      m.elderlyId = elderly2;
      m.userId = caregiverId;
      m.roles = '["CAREGIVER"]';
      m.status = 'ACTIVE';
    });
    await memberships.create((m) => {
      m._raw._status = 'synced';
      m.elderlyId = coordOnlyElderly;
      m.userId = caregiverId;
      m.roles = '["FAMILY_COORDINATOR"]';
      m.status = 'ACTIVE';
    });
  });

  await assert.rejects(
    f.repo.clockIn({ user, elderlyId: coordOnlyElderly, nowMs: 1_000_000 }),
    /caregiverRoleRequired/,
  );

  const openEntry = await f.repo.clockIn({ user, elderlyId: elderly1, nowMs: 1_000_000 });
  assert.equal(openEntry.status, 'OPEN');
  assert.equal(openEntry.isPendingSync, true);

  await assert.rejects(
    f.repo.clockIn({ user, elderlyId: elderly2, nowMs: 1_100_000 }),
    /alreadyOpen/,
  );

  const closedEntry = await f.repo.clockOut({ user, entryId: openEntry.id, nowMs: 4_600_000 });
  assert.equal(closedEntry.status, 'CLOSED');
  assert.equal(closedEntry.clockOutAt, 4_600_000);

  // Now a new shift can be opened on elderly2, and corrected after >12h.
  const t0 = 10_000_000;
  const overdue = await f.repo.clockIn({ user, elderlyId: elderly2, nowMs: t0 });
  const nowOver12h = t0 + domain.OVERDUE_OPEN_MS + 60_000;
  const corrected = await f.repo.correctOverdueTimeEntry({
    user,
    entryId: overdue.id,
    clockOutAt: t0 + 8 * 3_600_000,
    reason: 'Olvidé cerrar el turno al salir',
    nowMs: nowOver12h,
  });
  assert.equal(corrected.status, 'CORRECTED');
  assert.equal(corrected.correctionReason, 'Olvidé cerrar el turno al salir');
  assert.equal(corrected.correctedAt, nowOver12h);
  assert.equal(await f.database.get('time_entries').query().fetchCount(), 2);
});

test('sync resolves 409 ALREADY_OPEN by discarding duplicate local OPEN and pulling canonical', async () => {
  const database = createDatabase();
  const caregiverId = randomUUID();
  const elderlyId = randomUUID();
  const canonicalId = randomUUID();
  const duplicateLocalId = randomUUID();

  const EMPTY = { created: [], updated: [], deleted: [] };
  let pullCount = 0;
  const endpoints = {
    pullSync: async () => {
      pullCount += 1;
      return {
        changes: {
          care_shifts: EMPTY,
          time_entries: EMPTY,
          visits: EMPTY,
          pantry_items: EMPTY,
        },
        timestamp: 5_000 + pullCount,
      };
    },
    pushSync: async () => {
      throw new ApiError('Conflicto', {
        status: 409,
        details: {
          conflicts: [
            {
              table: 'time_entries',
              id: duplicateLocalId,
              deleted: true,
              reason: 'ALREADY_OPEN',
              canonical: {
                id: canonicalId,
                elderly_id: elderlyId,
                caregiver_id: caregiverId,
                clock_in_at: 1_000,
                clock_out_at: null,
                status: 'OPEN',
                correction_reason: null,
                corrected_at: null,
                created_at: 1_000,
                updated_at: 1_000,
              },
            },
          ],
        },
      });
    },
  };

  const { syncDatabase } = createTypescriptLoader({
    './index': { database },
    '@/api/endpoints/sync': endpoints,
    '@/api/errors': { ApiError, isApiError: (e) => e instanceof ApiError },
    '@/i18n/core': { t: (k) => k },
  })('src/database/sync.ts');

  await database.write(() =>
    database.get('time_entries').create((row) => {
      row._raw.id = duplicateLocalId;
      row.elderlyId = elderlyId;
      row.caregiverId = caregiverId;
      row.clockInAt = 2_000;
      row.clockOutAt = null;
      row.status = 'OPEN';
    }),
  );

  await syncDatabase();

  const rows = await database.get('time_entries').query().fetch();
  assert.deepEqual(
    rows.map((r) => r.id),
    [canonicalId],
  );
  assert.equal(rows[0].clockInAt, 1_000);
  assert.equal(rows[0]._raw._status, 'synced');
});
