const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');

const {
  validateRule,
  normalizeRule,
  expandShiftsInRange,
  intervalsCoveringDay,
  detectOverlapWarnings,
  detectGapWarningsForDay,
  detectShiftWarnings,
  findDuplicateStartDate,
  formatDuplicateShiftMessage,
  findNextOccurrences,
  findPreviousOccurrences,
  buildHandoverEdges,
  isOvernight,
  addDays,
  formatShiftSyncStatus,
  dateToDayIndex,
  dayIndexToDate,
  collectGapProbeDates,
} = loadTypescript('src/domain/careShifts.ts');

const {
  WEEKDAY_CHIP_ORDER,
  WEEKDAY_CHIP_SHORT,
  resolveCaregiverFullName,
  formatHandoverSummary,
  formatAgendaTimeLabels,
  formatDetailSchedule,
  formatAssignmentTypeLabel,
  presentShiftWarning,
  buildShiftAgenda,
  agendaRangeLabel,
  fingerprintShiftWarnings,
  isContiguousHandover,
  buildShiftSaveConfirmKey,
} = loadTypescript('src/domain/careShiftsPresentation.ts');

const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');
const { CareMembership } = models;

function shift(partial) {
  return {
    id: partial.id ?? randomUUID(),
    caregiverId: partial.caregiverId ?? randomUUID(),
    assignmentType: partial.assignmentType ?? 'ONCE',
    startDate: partial.startDate,
    endDate: partial.endDate ?? null,
    weekDays: partial.weekDays ?? null,
    startTime: partial.startTime,
    endTime: partial.endTime,
  };
}

function fixtureDb() {
  return new Database({
    adapter: new Loki({
      schema,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
}

test('schema includes care_shifts (v10), official visits (v11) and idempotent visits DDL (v12)', () => {
  const migrationsModule = loadTypescript('src/database/migrations.ts');
  const migrations = migrationsModule.default;
  assert.ok(schema.version >= 12);
  assert.equal(migrations.maxVersion, schema.version);
  assert.ok(schema.tables.care_shifts);
  assert.ok(schema.tables.visits);
  assert.equal(schema.tables.care_visits, undefined);
  assert.ok(schema.tables.handover_extractions);

  const byVersion = new Map(migrations.sortedMigrations.map((step) => [step.toVersion, step]));
  assert.ok(byVersion.get(9)?.steps?.length > 0);
  assert.ok(byVersion.get(10)?.steps?.length > 0);
  assert.ok(byVersion.get(11)?.steps?.length > 0);
  assert.ok(byVersion.get(12)?.steps?.length > 0);

  const v9Sql = JSON.stringify(byVersion.get(9));
  const v10Sql = JSON.stringify(byVersion.get(10));
  const v11Sql = JSON.stringify(byVersion.get(11));
  const v12Sql = JSON.stringify(byVersion.get(12));
  assert.match(v9Sql, /handover_extractions/);
  assert.match(v9Sql, /summary_text/);
  assert.match(v10Sql, /care_shifts/);
  assert.match(v11Sql, /visits/);
  assert.match(v11Sql, /create_table/);
  assert.match(v12Sql, /create table if not exists \\"visits\\"/);
  assert.match(v12Sql, /visits_elderly_id/);
  assert.match(v12Sql, /visits_visit_date/);
  assert.match(v12Sql, /visits__status/);
  assert.doesNotMatch(v12Sql, /create_table/);
  assert.doesNotMatch(v9Sql, /care_shifts/);
  assert.doesNotMatch(v10Sql, /handover_extractions/);
  assert.doesNotMatch(v10Sql, /visits/);
  assert.doesNotMatch(v11Sql, /care_shifts/);
  assert.doesNotMatch(v11Sql, /care_visits/);
  assert.doesNotMatch(v12Sql, /care_visits/);
  assert.equal(
    migrationsModule.VISITS_TABLE_IF_NOT_EXISTS_SQL,
    'create table if not exists "visits" ("id" primary key, "_changed", "_status", "elderly_id", "title", "professional", "modality", "visit_date", "start_time", "end_time", "location", "attendee_id", "notes", "created_at", "updated_at");' +
      'create index if not exists "visits_elderly_id" on "visits" ("elderly_id");' +
      'create index if not exists "visits_visit_date" on "visits" ("visit_date");' +
      'create index if not exists "visits__status" on "visits" ("_status");',
  );

  // v12 SQL matches Watermelon encode of the official v11 createTable, plus IF NOT EXISTS on the table.
  const { encodeMigrationSteps } = require('@nozbe/watermelondb/adapters/sqlite/encodeSchema');
  const encodedV11 = encodeMigrationSteps(byVersion.get(11).steps);
  assert.equal(
    migrationsModule.VISITS_TABLE_IF_NOT_EXISTS_SQL.replace(
      'create table if not exists',
      'create table',
    ),
    encodedV11,
  );
  // sql-only v12 must not force a visits migration.tables snapshot (pending local visits stay safe).
  const getSyncChanges = require('@nozbe/watermelondb/Schema/migrations/getSyncChanges').default;
  const syncFrom11 = getSyncChanges(migrations, 11, migrations.maxVersion);
  assert.ok(!syncFrom11.tables.includes('visits'));
  assert.deepEqual(syncFrom11.tables, ['family_messages', 'family_message_reads']);
  const syncFrom10 = getSyncChanges(migrations, 10, migrations.maxVersion);
  assert.deepEqual(syncFrom10.tables, ['visits', 'family_messages', 'family_message_reads']);

  const loadSync = createTypescriptLoader({
    './index': { database: fixtureDb() },
    '@/api/endpoints/sync': {
      pullSync: async () => ({ changes: {}, timestamp: 1 }),
      pushSync: async () => {},
    },
    '@/api/errors': {
      ApiError: class ApiError extends Error {},
      isApiError: () => false,
    },
  });
  const { CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION } = loadSync('src/database/sync.ts');
  assert.equal(CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION, 10);
});

test('validation rejects equal times and invalid weekly fields', () => {
  assert.match(
    validateRule({
      assignmentType: 'ONCE',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: null,
      startTime: '10:00',
      endTime: '10:00',
    }),
    /distinta/,
  );
  assert.equal(
    validateRule({
      assignmentType: 'ONCE',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: null,
      startTime: '22:00',
      endTime: '06:00',
    }),
    null,
  );
  assert.ok(isOvernight('22:00', '06:00'));
});

test('overnight weekly Monday overlaps Tuesday morning weekly in both directions', () => {
  const night = shift({
    id: 'night',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    weekDays: [1],
    startTime: '22:00',
    endTime: '06:00',
  });
  const morning = shift({
    id: 'morning',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    weekDays: [2],
    startTime: '05:00',
    endTime: '09:00',
  });
  const forward = detectOverlapWarnings(night, [morning]);
  const reverse = detectOverlapWarnings(morning, [night]);
  assert.equal(forward.length, 1);
  assert.equal(reverse.length, 1);
  assert.equal(forward[0].kind, 'overlap');
  assert.equal(reverse[0].kind, 'overlap');
});

test('ONCE overnight overlaps next-day WEEKLY and series end spill is detected', () => {
  const onceNight = shift({
    id: 'once-night',
    assignmentType: 'ONCE',
    startDate: '2026-11-16', // Monday
    startTime: '22:00',
    endTime: '06:00',
  });
  const weeklyTue = shift({
    id: 'weekly-tue',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-01',
    weekDays: [2],
    startTime: '05:00',
    endTime: '09:00',
  });
  assert.equal(detectOverlapWarnings(onceNight, [weeklyTue]).length, 1);
  assert.equal(detectOverlapWarnings(weeklyTue, [onceNight]).length, 1);

  const endingMon = shift({
    id: 'ending',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-02',
    endDate: '2026-11-16', // last start Monday night spills into Tuesday
    weekDays: [1],
    startTime: '22:00',
    endTime: '06:00',
  });
  const tueOnly = shift({
    id: 'tue-only',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-17',
    weekDays: [2],
    startTime: '05:00',
    endTime: '08:00',
  });
  assert.equal(detectOverlapWarnings(endingMon, [tueOnly]).length, 1);
});

test('expand and day coverage keep overnight leftovers without inventing a false night gap', () => {
  const night = shift({
    id: 'night',
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '22:00',
    endTime: '06:00',
  });
  const day = shift({
    id: 'day',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    startTime: '06:00',
    endTime: '14:00',
  });
  assert.deepEqual(detectGapWarningsForDay([night, day], '2026-11-17'), []);
});

test('adjacency does not overlap; partial overlap does; union closes a gap', () => {
  const a = shift({ id: 'a', startDate: '2026-11-16', startTime: '08:00', endTime: '12:00' });
  const b = shift({ id: 'b', startDate: '2026-11-16', startTime: '12:00', endTime: '16:00' });
  assert.deepEqual(detectOverlapWarnings(a, [b]), []);
  const overlapping = shift({
    id: 'c',
    startDate: '2026-11-16',
    startTime: '11:00',
    endTime: '13:00',
  });
  assert.equal(detectOverlapWarnings(overlapping, [a, b]).length > 0, true);

  const left = shift({ id: 'left', startDate: '2026-11-16', startTime: '08:00', endTime: '10:00' });
  const right = shift({
    id: 'right',
    startDate: '2026-11-16',
    startTime: '12:00',
    endTime: '14:00',
  });
  assert.equal(detectGapWarningsForDay([left, right], '2026-11-16').length, 1);
  const bridge = shift({
    id: 'bridge',
    startDate: '2026-11-16',
    startTime: '10:00',
    endTime: '12:00',
  });
  assert.deepEqual(detectGapWarningsForDay([left, right, bridge], '2026-11-16'), []);
});

test('gap probes other weekdays when bridge only covers focusDate', () => {
  const draft = shift({
    id: 'draft',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    weekDays: [1, 2],
    startTime: '12:00',
    endTime: '16:00',
  });
  const early = shift({
    id: 'early',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    weekDays: [1, 2],
    startTime: '08:00',
    endTime: '10:00',
  });
  const bridgeMonOnly = shift({
    id: 'bridge-mon',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    weekDays: [1],
    startTime: '10:00',
    endTime: '12:00',
  });
  const warnings = detectShiftWarnings({
    draft,
    existing: [early, bridgeMonOnly],
    excludeId: draft.id,
    focusDate: '2026-11-16', // Monday fully covered; Tuesday still gapped
  });
  assert.equal(
    warnings.some((warning) => warning.kind === 'gap' && warning.date === '2026-11-17'),
    true,
  );
});

test('gap probes a week after each validity change, including distant bridge holes', () => {
  const left = shift({
    id: 'left',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '08:00',
    endTime: '10:00',
  });
  const draft = shift({
    id: 'draft',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '12:00',
    endTime: '16:00',
  });
  const bridgeOld = shift({
    id: 'bridge-old',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: '2027-02-03', // Wednesday
    weekDays: [2],
    startTime: '10:00',
    endTime: '12:00',
  });
  const bridgeLater = shift({
    id: 'bridge-later',
    assignmentType: 'WEEKLY',
    startDate: '2027-04-07', // Wednesday
    endDate: null,
    weekDays: [2],
    startTime: '10:00',
    endTime: '12:00',
  });
  const unrelated = shift({
    id: 'unrelated',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: '2030-12-04',
    weekDays: [5],
    startTime: '08:00',
    endTime: '09:00',
  });
  const warnings = detectShiftWarnings({
    draft,
    existing: [left, bridgeOld, bridgeLater, unrelated],
    excludeId: draft.id,
    focusDate: '2026-11-16',
  });
  assert.equal(
    warnings.some(
      (warning) =>
        warning.kind === 'gap' &&
        warning.date === '2027-02-09' &&
        warning.fromLabel === '10:00' &&
        warning.toLabel === '12:00',
    ),
    true,
  );
  // Unrelated Friday years should not spam gaps where the draft does not participate.
  assert.equal(
    warnings.every((warning) => warning.kind !== 'gap' || warning.date.slice(0, 4) !== '2030'),
    true,
  );
  const probes = collectGapProbeDates(
    [draft, left, bridgeOld, bridgeLater, unrelated].map((row) => normalizeRule(row)),
    '2026-11-16',
  );
  assert.equal(probes.includes('2027-02-09'), true);
});

test('open weekly series detects far-future conflicts without scanning an arbitrary horizon', () => {
  const early = shift({
    id: 'early',
    assignmentType: 'WEEKLY',
    startDate: '2026-01-05',
    endDate: null,
    weekDays: [1],
    startTime: '08:00',
    endTime: '16:00',
  });
  const lateConflict = shift({
    id: 'late',
    assignmentType: 'WEEKLY',
    startDate: '2035-06-04',
    endDate: null,
    weekDays: [1],
    startTime: '12:00',
    endTime: '20:00',
  });
  const warnings = detectOverlapWarnings(lateConflict, [early]);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].date, '2035-06-04');
});

test('draft warnings exclude the edited record and still compare the draft', () => {
  const existing = shift({
    id: 'edit-me',
    startDate: '2026-11-16',
    startTime: '08:00',
    endTime: '16:00',
  });
  const other = shift({
    id: 'other',
    startDate: '2026-11-16',
    startTime: '15:00',
    endTime: '20:00',
  });
  assert.equal(
    detectShiftWarnings({
      draft: { ...existing, startTime: '09:00', endTime: '17:00' },
      existing: [existing],
      excludeId: existing.id,
      focusDate: '2026-11-16',
    }).some((warning) => warning.kind === 'overlap'),
    false,
  );
  assert.equal(
    detectShiftWarnings({
      draft: { ...existing, startTime: '09:00', endTime: '17:00' },
      existing: [existing, other],
      excludeId: existing.id,
      focusDate: '2026-11-16',
    }).some((warning) => warning.kind === 'overlap' && warning.otherShiftId === other.id),
    true,
  );
});

test('editing warns when withdrawing a weekday that leaves a team gap', () => {
  const left = shift({
    id: 'left',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1, 2],
    startTime: '08:00',
    endTime: '10:00',
  });
  const right = shift({
    id: 'right',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1, 2],
    startTime: '12:00',
    endTime: '16:00',
  });
  const original = shift({
    id: 'edit',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1, 2],
    startTime: '10:00',
    endTime: '12:00',
  });
  const draft = { ...original, weekDays: [1] };
  const editWarnings = detectShiftWarnings({
    draft,
    existing: [left, right, original],
    excludeId: 'edit',
    focusDate: '2026-11-16',
  });
  assert.equal(
    editWarnings.some(
      (warning) =>
        warning.kind === 'gap' &&
        warning.date === '2026-11-17' &&
        warning.fromLabel === '10:00' &&
        warning.toLabel === '12:00',
    ),
    true,
  );

  // Create (no original row): only draft days — Tuesday hole is not attributed to this draft.
  const createWarnings = detectShiftWarnings({
    draft: {
      assignmentType: 'WEEKLY',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: [1],
      startTime: '10:00',
      endTime: '12:00',
    },
    existing: [left, right],
    focusDate: '2026-11-16',
  });
  assert.equal(
    createWarnings.every((warning) => warning.kind !== 'gap' || warning.date !== '2026-11-17'),
    true,
  );
});

test('editing warns when shortening endDate leaves a gap after the series', () => {
  const left = shift({
    id: 'left',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '08:00',
    endTime: '10:00',
  });
  const right = shift({
    id: 'right',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '12:00',
    endTime: '16:00',
  });
  const original = shift({
    id: 'bridge',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: '2027-02-09',
    weekDays: [2],
    startTime: '10:00',
    endTime: '12:00',
  });
  const draft = { ...original, endDate: '2027-02-02' };
  const warnings = detectShiftWarnings({
    draft,
    existing: [left, right, original],
    excludeId: 'bridge',
    focusDate: '2026-11-16',
  });
  assert.equal(
    warnings.some(
      (warning) =>
        warning.kind === 'gap' &&
        warning.date === '2027-02-09' &&
        warning.fromLabel === '10:00' &&
        warning.toLabel === '12:00',
    ),
    true,
  );
});

test('editing overnight warns about withdrawn next-morning spill; filler avoids false gap', () => {
  const evening = shift({
    id: 'evening',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1],
    startTime: '20:00',
    endTime: '23:00',
  });
  const morning = shift({
    id: 'morning',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '02:00',
    endTime: '08:00',
  });
  const original = shift({
    id: 'overnight',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1],
    startTime: '23:00',
    endTime: '02:00',
  });
  // Drop overnight so Tuesday 00–02 is no longer covered by this row.
  const draft = { ...original, startTime: '23:00', endTime: '00:30' };
  const withdrawn = detectShiftWarnings({
    draft,
    existing: [evening, morning, original],
    excludeId: 'overnight',
    focusDate: '2026-11-16',
  });
  assert.equal(
    withdrawn.some(
      (warning) =>
        warning.kind === 'gap' &&
        warning.date === '2026-11-17' &&
        warning.fromLabel === '00:30' &&
        warning.toLabel === '02:00',
    ),
    true,
  );

  const filler = shift({
    id: 'filler',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [2],
    startTime: '00:30',
    endTime: '02:00',
  });
  const covered = detectShiftWarnings({
    draft,
    existing: [evening, morning, original, filler],
    excludeId: 'overnight',
    focusDate: '2026-11-16',
  });
  assert.equal(
    covered.every(
      (warning) =>
        warning.kind !== 'gap' ||
        warning.date !== '2026-11-17' ||
        warning.fromLabel !== '00:30' ||
        warning.toLabel !== '02:00',
    ),
    true,
  );
});

test('handover resolves previous/next across midnight and across multi-week gaps', () => {
  const evening = shift({
    id: 'evening',
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '18:00',
    endTime: '22:00',
  });
  const nextMorning = shift({
    id: 'morning',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    startTime: '08:00',
    endTime: '12:00',
  });
  const edges = buildHandoverEdges([evening, nextMorning], '2026-11-16');
  assert.equal(edges.length, 1);
  assert.equal(edges[0].outgoing.shiftId, 'evening');
  assert.equal(edges[0].incoming.shiftId, 'morning');
  assert.equal(edges[0].incoming.startDate, '2026-11-17');

  const farOnce = shift({
    id: 'far-once',
    assignmentType: 'ONCE',
    startDate: '2026-12-07', // three weeks later
    startTime: '09:00',
    endTime: '11:00',
  });
  const afterEvening = dateToDayIndex('2026-11-16') * 1440 + 22 * 60;
  const nextFar = findNextOccurrences([farOnce], afterEvening);
  assert.equal(nextFar.length, 1);
  assert.equal(nextFar[0].startDate, '2026-12-07');
  const previousFar = findPreviousOccurrences(
    [evening],
    dateToDayIndex('2026-12-07') * 1440 + 9 * 60,
  );
  assert.equal(previousFar.length, 1);
  assert.equal(previousFar[0].shiftId, 'evening');

  const weekly = shift({
    id: 'weekly',
    assignmentType: 'WEEKLY',
    startDate: '2026-11-02',
    weekDays: [1],
    startTime: '08:00',
    endTime: '16:00',
  });
  // Same series: exclude current Monday occurrence, still find next Monday.
  const nextWeek = findNextOccurrences([weekly], dateToDayIndex('2026-11-16') * 1440 + 16 * 60, {
    shiftId: 'weekly',
    startDate: '2026-11-16',
  });
  assert.equal(nextWeek.length, 1);
  assert.equal(nextWeek[0].startDate, '2026-11-23');

  const withPrevious = buildHandoverEdges([evening, nextMorning], '2026-11-17');
  assert.equal(withPrevious[0].previous.shiftId, 'evening');
  assert.equal(withPrevious[0].outgoing.shiftId, 'morning');

  const twinA = shift({
    id: 'twin-a',
    startDate: '2026-11-17',
    startTime: '08:00',
    endTime: '10:00',
  });
  const twinB = shift({
    id: 'twin-b',
    startDate: '2026-11-17',
    startTime: '08:00',
    endTime: '10:00',
  });
  const tied = buildHandoverEdges([evening, twinA, twinB], '2026-11-16');
  assert.equal(tied[0].incoming, null);
  assert.equal(tied[0].ambiguousIncoming, true);
});

test('civil day index round-trips across a typical DST spring-forward boundary', () => {
  const before = '2026-03-28';
  const after = '2026-03-30';
  assert.equal(dayIndexToDate(dateToDayIndex(before)), before);
  assert.equal(dayIndexToDate(dateToDayIndex(after)), after);
  assert.equal(addDays(before, 2), after);
});

test('sync status always shows last update separately from offline notice', () => {
  const offlineNever = formatShiftSyncStatus({ offline: true, lastSyncedAt: null });
  assert.equal(offlineNever.lastUpdateLine, 'Aún sin sincronizar');
  assert.equal(offlineNever.offlineNotice, 'Sin conexión · Mostrando los datos guardados');
  assert.match(offlineNever.notDownloadedMessage, /Aún no hay datos descargados/);

  const syncedAt = Date.now();
  const offlineCached = formatShiftSyncStatus({ offline: true, lastSyncedAt: syncedAt });
  assert.match(offlineCached.lastUpdateLine, /^Última actualización:/);
  assert.equal(offlineCached.offlineNotice, 'Sin conexión · Mostrando los datos guardados');
  assert.equal(offlineCached.notDownloadedMessage, null);

  const online = formatShiftSyncStatus({ offline: false, lastSyncedAt: syncedAt });
  assert.match(online.lastUpdateLine, /^Última actualización:/);
  assert.equal(online.offlineNotice, null);
});

test('findDuplicateStartDate blocks same caregiver day+hours including far weekly intersection', () => {
  const caregiverId = 'cg-dup';
  const existingOnce = shift({
    id: 'existing',
    caregiverId,
    startDate: '2026-11-16',
    startTime: '08:00',
    endTime: '16:00',
  });

  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
      },
      [existingOnce],
    ),
    '2026-11-16',
  );
  assert.match(
    formatDuplicateShiftMessage('2026-11-16', '08:00', '16:00'),
    /turno repetido.*08:00–16:00/,
  );

  // Same hours, other day or other caregiver — allowed.
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-17',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
      },
      [existingOnce],
    ),
    null,
  );
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId: 'other-cg',
        assignmentType: 'ONCE',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
      },
      [existingOnce],
    ),
    null,
  );

  // Editing self without schedule change is not a duplicate.
  assert.equal(
    findDuplicateStartDate(
      {
        id: 'existing',
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
      },
      [existingOnce],
    ),
    null,
  );

  // ONCE vs open WEEKLY sharing a far weekday occurrence.
  const openWeekly = shift({
    id: 'weekly-open',
    caregiverId,
    assignmentType: 'WEEKLY',
    startDate: '2026-01-05', // Monday
    endDate: null,
    weekDays: [1],
    startTime: '08:00',
    endTime: '16:00',
  });
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2027-06-14', // Monday far ahead
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
      },
      [openWeekly],
    ),
    '2027-06-14',
  );

  // Two WEEKLY patterns that share a weekday inside inclusive end ranges.
  const monWed = shift({
    id: 'mon-wed',
    caregiverId,
    assignmentType: 'WEEKLY',
    startDate: '2026-11-02',
    endDate: '2026-12-31',
    weekDays: [1, 3],
    startTime: '09:00',
    endTime: '17:00',
  });
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'WEEKLY',
        startDate: '2026-12-01',
        endDate: null,
        weekDays: [3, 5],
        startTime: '09:00',
        endTime: '17:00',
      },
      [monWed],
    ),
    '2026-12-02', // first Wednesday on/after 2026-12-01 within monWed end
  );

  // Patterns without a shared occurrence stay allowed.
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'WEEKLY',
        startDate: '2026-11-02',
        endDate: '2026-11-30',
        weekDays: [2],
        startTime: '09:00',
        endTime: '17:00',
      },
      [monWed],
    ),
    null,
  );

  // Inclusive endDate still counts as an occurrence start.
  const endingFri = shift({
    id: 'ending-fri',
    caregiverId,
    assignmentType: 'WEEKLY',
    startDate: '2026-11-02',
    endDate: '2026-11-20', // Friday
    weekDays: [5],
    startTime: '10:00',
    endTime: '14:00',
  });
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-20',
        endDate: null,
        weekDays: null,
        startTime: '10:00',
        endTime: '14:00',
      },
      [endingFri],
    ),
    '2026-11-20',
  );

  // Overnight: same start day + full times collide; notes/assignment type do not distinguish.
  const night = shift({
    id: 'night',
    caregiverId,
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '22:00',
    endTime: '06:00',
    notes: 'Original',
  });
  assert.equal(
    findDuplicateStartDate(
      {
        caregiverId,
        assignmentType: 'WEEKLY',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: [1],
        startTime: '22:00',
        endTime: '06:00',
      },
      [night],
    ),
    '2026-11-16',
  );
});

test('repository enforces coordinator, tokens, and historical inactive edits', async () => {
  const database = fixtureDb();
  const load = createTypescriptLoader({
    './index': { database },
    '../index': { database },
  });
  const {
    setLocalWritesEnabled,
    setLocalWriteContext,
    captureLocalWriteToken,
    getLocalWriteGeneration,
  } = load('src/database/localWrites.ts');
  const { createCareShift, updateCareShift, deleteCareShift } = load(
    'src/database/repositories/careShifts.ts',
  );

  const coordinatorId = randomUUID();
  const caregiverId = randomUUID();
  const inactiveCaregiverId = randomUUID();
  const elderlyId = randomUUID();
  const otherElderlyId = randomUUID();

  setLocalWritesEnabled(true);
  await database.write(async () => {
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = elderlyId;
      row.userId = coordinatorId;
      row.roles = CareMembership.serializeRoles(['FAMILY_COORDINATOR']);
      row.status = 'ACTIVE';
    });
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = elderlyId;
      row.userId = caregiverId;
      row.roles = CareMembership.serializeRoles(['CAREGIVER']);
      row.status = 'ACTIVE';
    });
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = elderlyId;
      row.userId = inactiveCaregiverId;
      row.roles = CareMembership.serializeRoles(['CAREGIVER']);
      row.status = 'INACTIVE';
    });
  });

  const coordinator = { userId: coordinatorId, role: 'FAMILY_COORDINATOR' };
  const caregiverUser = { userId: caregiverId, role: 'CAREGIVER' };
  setLocalWriteContext({ userId: caregiverId, elderlyId });
  await assert.rejects(
    createCareShift(
      caregiverUser,
      elderlyId,
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
        notes: null,
      },
      captureLocalWriteToken(caregiverId, elderlyId),
    ),
    /coordinador/,
  );

  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  const token = captureLocalWriteToken(coordinatorId, elderlyId);
  const created = await createCareShift(
    coordinator,
    elderlyId,
    {
      caregiverId,
      assignmentType: 'WEEKLY',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: [1, 3, 5],
      startTime: '08:00',
      endTime: '16:00',
      notes: 'Mañana',
    },
    token,
  );

  // Changing elderly without session bump invalidates the same tokenA+argsA callback.
  const tokenA = captureLocalWriteToken(coordinatorId, elderlyId);
  const draftA = {
    caregiverId,
    assignmentType: 'WEEKLY',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: [1, 3, 5],
    startTime: '09:00',
    endTime: '17:00',
    notes: 'Stale person',
  };
  setLocalWriteContext({ userId: coordinatorId, elderlyId: otherElderlyId });
  await assert.rejects(
    updateCareShift(coordinator, created, draftA, tokenA),
    /contexto de cuidado/,
  );

  // Deferred delete Alert callback with the same captured token must also fail.
  await assert.rejects(deleteCareShift(coordinator, created, tokenA), /contexto de cuidado/);

  // Account switch (same elderly) also invalidates a deferred delete callback.
  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  const tokenAccount = captureLocalWriteToken(coordinatorId, elderlyId);
  setLocalWriteContext({ userId: caregiverId, elderlyId });
  await assert.rejects(deleteCareShift(coordinator, created, tokenAccount), /contexto de cuidado/);

  // Session bump still invalidates.
  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  const beforeSession = captureLocalWriteToken(coordinatorId, elderlyId);
  setLocalWritesEnabled(false);
  setLocalWritesEnabled(true);
  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  assert.notEqual(beforeSession.generation, getLocalWriteGeneration());
  await assert.rejects(
    updateCareShift(coordinator, created, draftA, beforeSession),
    /sesión ha cambiado/,
  );

  const fresh = captureLocalWriteToken(coordinatorId, elderlyId);
  await updateCareShift(
    coordinator,
    created,
    {
      caregiverId,
      assignmentType: 'WEEKLY',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: [1, 3, 5],
      startTime: '09:00',
      endTime: '17:00',
      notes: 'Notas',
    },
    fresh,
  );
  assert.equal(created.startTime, '09:00');

  await assert.rejects(
    updateCareShift(
      coordinator,
      created,
      {
        caregiverId: inactiveCaregiverId,
        assignmentType: 'WEEKLY',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: [1, 3, 5],
        startTime: '09:00',
        endTime: '17:00',
        notes: 'Notas',
      },
      captureLocalWriteToken(coordinatorId, elderlyId),
    ),
    /activos/,
  );

  // Historical inactive assignee: edit notes without destination membership checks.
  await database.write(async () => {
    await created.update((record) => {
      record.caregiverId = inactiveCaregiverId;
    });
  });
  // Also revoke caregiver role entirely — still allowed when not reassigning.
  const inactiveMembership = (await database.get('care_memberships').query().fetch()).find(
    (row) => row.userId === inactiveCaregiverId,
  );
  await database.write(async () => {
    await inactiveMembership.update((row) => {
      row.roles = CareMembership.serializeRoles([]);
      row.status = 'REVOKED';
    });
  });
  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  await updateCareShift(
    coordinator,
    created,
    {
      caregiverId: inactiveCaregiverId,
      assignmentType: 'WEEKLY',
      startDate: '2026-11-16',
      endDate: null,
      weekDays: [1, 3, 5],
      startTime: '10:00',
      endTime: '18:00',
      notes: 'Histórico',
    },
    captureLocalWriteToken(coordinatorId, elderlyId),
  );
  assert.equal(created.startTime, '10:00');
  assert.equal(created.notes, 'Histórico');

  await deleteCareShift(coordinator, created, captureLocalWriteToken(coordinatorId, elderlyId));
  assert.equal(await database.get('care_shifts').query().fetchCount(), 0);
});

test('repository blocks duplicate creates/edits, serializes races, and isolates elderly', async () => {
  const database = fixtureDb();
  const load = createTypescriptLoader({
    './index': { database },
    '../index': { database },
  });
  const { setLocalWritesEnabled, setLocalWriteContext, captureLocalWriteToken } = load(
    'src/database/localWrites.ts',
  );
  const { createCareShift, updateCareShift, deleteCareShift } = load(
    'src/database/repositories/careShifts.ts',
  );

  const coordinatorId = randomUUID();
  const caregiverId = randomUUID();
  const otherCaregiverId = randomUUID();
  const elderlyId = randomUUID();
  const otherElderlyId = randomUUID();

  setLocalWritesEnabled(true);
  await database.write(async () => {
    for (const [userId, roles] of [
      [coordinatorId, ['FAMILY_COORDINATOR']],
      [caregiverId, ['CAREGIVER']],
      [otherCaregiverId, ['CAREGIVER']],
    ]) {
      await database.get('care_memberships').create((row) => {
        row._raw.id = randomUUID();
        row.elderlyId = elderlyId;
        row.userId = userId;
        row.roles = CareMembership.serializeRoles(roles);
        row.status = 'ACTIVE';
      });
    }
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = otherElderlyId;
      row.userId = coordinatorId;
      row.roles = CareMembership.serializeRoles(['FAMILY_COORDINATOR']);
      row.status = 'ACTIVE';
    });
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = otherElderlyId;
      row.userId = caregiverId;
      row.roles = CareMembership.serializeRoles(['CAREGIVER']);
      row.status = 'ACTIVE';
    });
  });

  const coordinator = { userId: coordinatorId, role: 'FAMILY_COORDINATOR' };
  const draftOnce = {
    caregiverId,
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    endDate: null,
    weekDays: null,
    startTime: '08:00',
    endTime: '16:00',
    notes: null,
  };

  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  const first = await createCareShift(
    coordinator,
    elderlyId,
    draftOnce,
    captureLocalWriteToken(coordinatorId, elderlyId),
  );

  await assert.rejects(
    createCareShift(
      coordinator,
      elderlyId,
      { ...draftOnce, notes: 'otra nota' },
      captureLocalWriteToken(coordinatorId, elderlyId),
    ),
    /turno repetido/,
  );
  assert.equal(await database.get('care_shifts').query().fetchCount(), 1);

  // Concurrent identical creates: at most one row.
  const raceDraft = {
    caregiverId,
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    endDate: null,
    weekDays: null,
    startTime: '09:00',
    endTime: '13:00',
    notes: null,
  };
  const raceResults = await Promise.allSettled([
    createCareShift(
      coordinator,
      elderlyId,
      raceDraft,
      captureLocalWriteToken(coordinatorId, elderlyId),
    ),
    createCareShift(
      coordinator,
      elderlyId,
      { ...raceDraft, notes: 'carrera' },
      captureLocalWriteToken(coordinatorId, elderlyId),
    ),
  ]);
  const raceOk = raceResults.filter((result) => result.status === 'fulfilled');
  const raceFail = raceResults.filter((result) => result.status === 'rejected');
  assert.equal(raceOk.length, 1);
  assert.equal(raceFail.length, 1);
  assert.match(String(raceFail[0].reason), /turno repetido/);
  assert.equal(await database.get('care_shifts').query().fetchCount(), 2);

  // Duplicate update fails and leaves the row unchanged.
  const second = raceOk[0].value;
  const beforeTime = second.startTime;
  const beforeNotes = second.notes;
  await assert.rejects(
    updateCareShift(
      coordinator,
      second,
      {
        caregiverId,
        assignmentType: 'ONCE',
        startDate: '2026-11-16',
        endDate: null,
        weekDays: null,
        startTime: '08:00',
        endTime: '16:00',
        notes: 'no debe guardar',
      },
      captureLocalWriteToken(coordinatorId, elderlyId),
    ),
    /turno repetido/,
  );
  assert.equal(second.startTime, beforeTime);
  assert.equal(second.notes, beforeNotes);

  // Self-edit without colliding with another row is allowed.
  await updateCareShift(
    coordinator,
    first,
    { ...draftOnce, notes: 'misma fila' },
    captureLocalWriteToken(coordinatorId, elderlyId),
  );
  assert.equal(first.notes, 'misma fila');

  // Other caregiver / other elderly with same hours are allowed.
  await createCareShift(
    coordinator,
    elderlyId,
    { ...draftOnce, caregiverId: otherCaregiverId },
    captureLocalWriteToken(coordinatorId, elderlyId),
  );
  setLocalWriteContext({ userId: coordinatorId, elderlyId: otherElderlyId });
  await createCareShift(
    coordinator,
    otherElderlyId,
    draftOnce,
    captureLocalWriteToken(coordinatorId, otherElderlyId),
  );

  // Deleted row no longer blocks a new create.
  setLocalWriteContext({ userId: coordinatorId, elderlyId });
  await deleteCareShift(coordinator, first, captureLocalWriteToken(coordinatorId, elderlyId));
  const recreated = await createCareShift(
    coordinator,
    elderlyId,
    draftOnce,
    captureLocalWriteToken(coordinatorId, elderlyId),
  );
  assert.equal(recreated.startDate, '2026-11-16');
});

function remoteCareShift(id, overrides = {}) {
  return {
    id,
    elderly_id: overrides.elderly_id ?? randomUUID(),
    caregiver_id: overrides.caregiver_id ?? randomUUID(),
    assignment_type: overrides.assignment_type ?? 'ONCE',
    start_date: overrides.start_date ?? '2026-11-16',
    end_date: overrides.end_date ?? null,
    week_days: overrides.week_days ?? null,
    start_time: overrides.start_time ?? '08:00',
    end_time: overrides.end_time ?? '16:00',
    notes: overrides.notes ?? null,
    created_at: overrides.created_at ?? 1000,
    updated_at: overrides.updated_at ?? 1000,
  };
}

function careShiftsSyncFixture(pullSyncImpl) {
  const migrations = loadTypescript('src/database/migrations.ts').default;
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
    '@/api/endpoints/sync': {
      // These tests exercise care_shifts only: the fake backend always returns `visits`.
      pullSync: async (lastPulledAt, signal) => {
        const response = await pullSyncImpl(lastPulledAt, signal);
        if (Object.prototype.hasOwnProperty.call(response.changes, 'visits')) {
          return response;
        }
        return {
          ...response,
          changes: { ...response.changes, visits: { created: [], updated: [], deleted: [] } },
        };
      },
      pushSync: async () => {},
    },
    '@/api/errors': { ApiError, isApiError: (error) => error instanceof ApiError },
  });
  return {
    database,
    ApiError,
    sync: load('src/database/sync.ts'),
    meta: load('src/database/careShiftsSyncMeta.ts'),
  };
}

test('pullSync body is only lastPulledAt', async () => {
  const calls = [];
  const load = createTypescriptLoader({
    '@/api/client': {
      apiPost: async (_path, body) => {
        calls.push(body);
        return { changes: {}, timestamp: 1 };
      },
    },
  });
  const { pullSync } = load('src/api/endpoints/sync.ts');
  await pullSync(null);
  await pullSync(10);
  assert.deepEqual(calls[0], { lastPulledAt: null });
  assert.deepEqual(calls[1], { lastPulledAt: 10 });
  assert.deepEqual(Object.keys(calls[0]), ['lastPulledAt']);
  assert.deepEqual(Object.keys(calls[1]), ['lastPulledAt']);
});

test('mergeCareShiftsBootstrap prefers incremental and reconciles absent known ids', () => {
  const load = createTypescriptLoader({
    './index': { database: fixtureDb() },
    '@/api/endpoints/sync': {
      pullSync: async () => ({ changes: {}, timestamp: 1 }),
      pushSync: async () => {},
    },
    '@/api/errors': {
      ApiError: class ApiError extends Error {},
      isApiError: () => false,
    },
  });
  const { mergeCareShiftsBootstrap } = load('src/database/sync.ts');
  const snapshotId = 'snap';
  const conflictId = 'conflict';
  const goneId = 'gone';
  const incrementalId = 'incr';
  const merged = mergeCareShiftsBootstrap(
    {
      log_entries: { created: [{ id: 'log-1' }], updated: [], deleted: [] },
      care_shifts: {
        created: [],
        updated: [remoteCareShift(conflictId, { notes: 'incremental-wins', updated_at: 3000 })],
        deleted: [incrementalId],
      },
    },
    {
      created: [
        remoteCareShift(snapshotId, { notes: 'from-snapshot' }),
        remoteCareShift(conflictId, { notes: 'snapshot-old', updated_at: 1000 }),
        remoteCareShift(incrementalId, { notes: 'will-be-deleted' }),
      ],
      updated: [],
      deleted: [],
    },
    new Set([goneId, conflictId]),
  );
  assert.deepEqual(
    merged.log_entries,
    { created: [{ id: 'log-1' }], updated: [], deleted: [] },
    'other tables come only from incremental',
  );
  const byId = new Map(merged.care_shifts.created.map((row) => [row.id, row]));
  assert.equal(byId.get(snapshotId).notes, 'from-snapshot');
  assert.equal(byId.get(conflictId).notes, 'incremental-wins');
  assert.equal(byId.has(incrementalId), false);
  assert.equal(byId.has(goneId), false);
  assert.deepEqual(new Set(merged.care_shifts.deleted), new Set([goneId, incrementalId]));
  assert.equal(merged.care_shifts.updated.length, 0);
});

test('care_shifts bootstrap uses snapshot+incremental, marks only on full table, preserves created', async () => {
  const userId = randomUUID();
  const elderlyA = randomUUID();
  const elderlyB = randomUUID();
  const oldRemoteId = randomUUID();
  const conflictId = randomUUID();
  const explicitDeleteId = randomUUID();
  const absentKnownId = randomUUID();
  const offlineCreatedId = randomUUID();
  const pullArgs = [];
  let includeCareShifts = false;
  let failSecondPull = false;
  let liveScope = { userId, elderlyIds: [elderlyA] };

  const f = careShiftsSyncFixture(async (lastPulledAt) => {
    pullArgs.push({ lastPulledAt });
    liveScope = { userId, elderlyIds: [elderlyA, elderlyB] };
    if (failSecondPull && lastPulledAt != null) {
      throw new Error('Incremental pull failed');
    }
    if (!includeCareShifts) {
      return { changes: {}, timestamp: Date.now() };
    }
    if (lastPulledAt == null) {
      return {
        changes: {
          care_shifts: {
            created: [
              remoteCareShift(oldRemoteId, { notes: 'historical', elderly_id: elderlyA }),
              remoteCareShift(conflictId, {
                notes: 'snapshot',
                elderly_id: elderlyA,
                updated_at: 1000,
              }),
              remoteCareShift(explicitDeleteId, { notes: 'to-delete', elderly_id: elderlyA }),
            ],
            updated: [],
            deleted: [],
          },
        },
        timestamp: 5000,
      };
    }
    return {
      changes: {
        care_shifts: {
          created: [],
          updated: [
            remoteCareShift(conflictId, {
              notes: 'incremental',
              elderly_id: elderlyA,
              updated_at: 9000,
            }),
          ],
          deleted: [explicitDeleteId],
        },
        log_entries: { created: [], updated: [], deleted: [] },
      },
      timestamp: 9000,
    };
  });

  const { syncDatabase, setCareShiftsSyncScopeProvider, onDatabaseSynced } = f.sync;
  const { loadCareShiftsLastSyncedAt, hasBootstrappedCareShifts } = f.meta;

  setCareShiftsSyncScopeProvider(() => liveScope);
  let notified = 0;
  const stop = onDatabaseSynced(() => {
    notified += 1;
  });

  // Already-known server row left over from a prior failed bootstrap / pre-cursor revocation.
  await f.database.write(async () => {
    await f.database.get('care_shifts').create((row) => {
      row._raw.id = absentKnownId;
      row._raw._status = 'synced';
      row.elderlyId = elderlyA;
      row.caregiverId = randomUUID();
      row.assignmentType = 'ONCE';
      row.startDate = '2026-11-01';
      row.endDate = null;
      row.weekDays = null;
      row.startTime = '08:00';
      row.endTime = '12:00';
      row.notes = 'revoked-before-cursor';
    });
  });

  // 1) Omitted table on first sync (cursor null) — no marker.
  liveScope = { userId, elderlyIds: [elderlyA] };
  await syncDatabase();
  assert.equal(await hasBootstrappedCareShifts(), false);
  assert.equal(await loadCareShiftsLastSyncedAt(userId, elderlyA), null);
  assert.equal(notified, 1);
  assert.equal(pullArgs.length, 1);
  assert.equal(pullArgs[0].lastPulledAt, null);

  // 2) Bootstrap with cursor: omitted snapshot table still does not mark / delete known rows.
  liveScope = { userId, elderlyIds: [elderlyA] };
  await syncDatabase();
  assert.equal(await hasBootstrappedCareShifts(), false);
  assert.equal(pullArgs.length, 3); // snapshot null + incremental cursor
  assert.equal(pullArgs[1].lastPulledAt, null);
  assert.notEqual(pullArgs[2].lastPulledAt, null);
  assert.equal(
    await f.database
      .get('care_shifts')
      .find(absentKnownId)
      .then((r) => r.notes),
    'revoked-before-cursor',
  );

  // 3) Failed second pull — no marker, bootstrap will retry.
  includeCareShifts = true;
  failSecondPull = true;
  const pullsBeforeFail = pullArgs.length;
  liveScope = { userId, elderlyIds: [elderlyA] };
  await assert.rejects(syncDatabase(), /Incremental pull failed/);
  assert.equal(await hasBootstrappedCareShifts(), false);
  assert.equal(pullArgs.length, pullsBeforeFail + 2);
  assert.equal(notified, 2);

  // Offline create must stay pending through pull/reconcile (push mock would otherwise ack it).
  await f.database.write(async () => {
    await f.database.get('care_shifts').create((row) => {
      row._raw.id = offlineCreatedId;
      row.elderlyId = elderlyA;
      row.caregiverId = randomUUID();
      row.assignmentType = 'ONCE';
      row.startDate = '2026-11-18';
      row.endDate = null;
      row.weekDays = null;
      row.startTime = '10:00';
      row.endTime = '14:00';
      row.notes = 'offline-create';
    });
  });
  assert.equal(
    (await f.database.get('care_shifts').find(offlineCreatedId))._raw._status,
    'created',
  );

  // 4) Successful bootstrap: table received, merge, reconcile; created is not tombstoned.
  failSecondPull = false;
  const pullsBeforeSuccess = pullArgs.length;
  liveScope = { userId, elderlyIds: [elderlyA] };
  await syncDatabase();
  assert.equal(await hasBootstrappedCareShifts(), true);
  assert.equal(typeof (await loadCareShiftsLastSyncedAt(userId, elderlyA)), 'number');
  assert.equal(await loadCareShiftsLastSyncedAt(userId, elderlyB), null);
  assert.equal(pullArgs.length, pullsBeforeSuccess + 2);
  assert.equal(pullArgs[pullsBeforeSuccess].lastPulledAt, null);
  assert.notEqual(pullArgs[pullsBeforeSuccess + 1].lastPulledAt, null);
  assert.equal(notified, 3);

  const shifts = await f.database.get('care_shifts').query().fetch();
  const byId = new Map(shifts.map((row) => [row.id, row]));
  assert.equal(byId.get(oldRemoteId)?.notes, 'historical');
  assert.equal(byId.get(conflictId)?.notes, 'incremental');
  assert.equal(byId.has(explicitDeleteId), false);
  assert.equal(byId.has(absentKnownId), false);
  // Preserved through reconcile (push may later ack it to synced — row must still exist).
  assert.equal(byId.get(offlineCreatedId)?.notes, 'offline-create');

  // 5) After bootstrap, normal sync is a single incremental pull (no extra snapshot).
  const pullsAfterBootstrap = pullArgs.length;
  liveScope = { userId, elderlyIds: [elderlyA, elderlyB] };
  await syncDatabase();
  assert.equal(pullArgs.length, pullsAfterBootstrap + 1);
  assert.notEqual(pullArgs[pullsAfterBootstrap].lastPulledAt, null);
  assert.equal(typeof (await loadCareShiftsLastSyncedAt(userId, elderlyB)), 'number');
  assert.equal(
    await f.database
      .get('care_shifts')
      .find(oldRemoteId)
      .then((r) => r.notes),
    'historical',
  );
  assert.equal(await f.database.get('care_shifts').query().fetchCount(), 3);

  stop();
});

test('valid empty care_shifts marks bootstrap; null scopeAtStart stamps live scope', async () => {
  const userId = randomUUID();
  const elderlyA = randomUUID();
  let emptyReads = 0;
  const f = careShiftsSyncFixture(async () => ({
    changes: { care_shifts: { created: [], updated: [], deleted: [] } },
    timestamp: Date.now(),
  }));
  f.sync.setCareShiftsSyncScopeProvider(() => {
    emptyReads += 1;
    if (emptyReads === 1) return null;
    return { userId, elderlyIds: [elderlyA] };
  });
  await f.sync.syncDatabase();
  assert.equal(await f.meta.hasBootstrappedCareShifts(), true);
  assert.equal(typeof (await f.meta.loadCareShiftsLastSyncedAt(userId, elderlyA)), 'number');
});

test('care_shifts omitted table during bootstrap does not delete known local rows', async () => {
  const knownId = randomUUID();
  const elderlyId = randomUUID();
  let pulls = 0;
  const f = careShiftsSyncFixture(async (lastPulledAt) => {
    pulls += 1;
    if (lastPulledAt == null && pulls > 1) {
      // Snapshot during bootstrap omits care_shifts entirely.
      return { changes: { log_entries: { created: [], updated: [], deleted: [] } }, timestamp: 1 };
    }
    return {
      changes: { log_entries: { created: [], updated: [], deleted: [] } },
      timestamp: Date.now(),
    };
  });

  await f.database.write(async () => {
    await f.database.get('care_shifts').create((row) => {
      row._raw.id = knownId;
      row._raw._status = 'synced';
      row.elderlyId = elderlyId;
      row.caregiverId = randomUUID();
      row.assignmentType = 'ONCE';
      row.startDate = '2026-11-01';
      row.endDate = null;
      row.weekDays = null;
      row.startTime = '08:00';
      row.endTime = '12:00';
      row.notes = 'keep-me';
    });
  });

  await f.sync.syncDatabase(); // establish cursor, omit table
  assert.equal(await f.meta.hasBootstrappedCareShifts(), false);
  await f.sync.syncDatabase(); // bootstrap attempt with omitted snapshot
  assert.equal(await f.meta.hasBootstrappedCareShifts(), false);
  assert.equal(
    await f.database
      .get('care_shifts')
      .find(knownId)
      .then((r) => r.notes),
    'keep-me',
  );
});

test('pending local update is kept when snapshot returns the same care_shift', async () => {
  const id = randomUUID();
  const elderlyId = randomUUID();
  let phase = 'seed';
  const f = careShiftsSyncFixture(async (lastPulledAt) => {
    if (phase === 'seed') {
      return {
        changes: {
          care_shifts: {
            created: [remoteCareShift(id, { notes: 'server', elderly_id: elderlyId })],
            updated: [],
            deleted: [],
          },
        },
        timestamp: 1000,
      };
    }
    if (lastPulledAt == null) {
      return {
        changes: {
          care_shifts: {
            created: [
              remoteCareShift(id, {
                notes: 'server-snapshot',
                elderly_id: elderlyId,
                updated_at: 2000,
              }),
            ],
            updated: [],
            deleted: [],
          },
        },
        timestamp: 2000,
      };
    }
    return {
      changes: { care_shifts: { created: [], updated: [], deleted: [] } },
      timestamp: 3000,
    };
  });

  await f.sync.syncDatabase();
  const local = await f.database.get('care_shifts').find(id);
  await f.database.write(async () => {
    await local.update((row) => {
      row.notes = 'local-edit';
    });
  });
  assert.equal(local._raw._status, 'updated');

  // Clear bootstrap so next sync with cursor runs snapshot+incremental.
  await f.database.localStorage.remove('kedeia.careShifts.bootstrapped');
  phase = 'bootstrap';
  await f.sync.syncDatabase();
  const after = await f.database.get('care_shifts').find(id);
  assert.equal(after.notes, 'local-edit');
  assert.equal(await f.meta.hasBootstrappedCareShifts(), true);
});

test('normalizeRule clears weekly fields for ONCE', () => {
  const normalized = normalizeRule({
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    endDate: '2026-11-20',
    weekDays: [1, 2],
    startTime: '08:00',
    endTime: '16:00',
  });
  assert.equal(normalized.endDate, null);
  assert.equal(normalized.weekDays, null);
});

test('expandShiftsInRange stays bounded for open weekly series', () => {
  const open = shift({
    id: 'open',
    assignmentType: 'WEEKLY',
    startDate: '2020-01-01',
    endDate: null,
    weekDays: [1],
    startTime: '08:00',
    endTime: '16:00',
  });
  const rows = expandShiftsInRange([open], '2026-11-16', '2026-11-22');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].startDate, '2026-11-16');
  assert.equal(intervalsCoveringDay([open], '2026-11-16').length, 1);
});

test('presentation keeps ISO weekday values with D-L-M-X-J-V-S chip order', () => {
  assert.deepEqual([...WEEKDAY_CHIP_ORDER], [7, 1, 2, 3, 4, 5, 6]);
  assert.equal(WEEKDAY_CHIP_SHORT[7], 'D');
  assert.equal(WEEKDAY_CHIP_SHORT[1], 'L');
  assert.equal(WEEKDAY_CHIP_SHORT[3], 'X');
});

test('resolveCaregiverFullName never substitutes Tú', () => {
  const caregiversById = new Map([['u1', { firstName: 'Ana', lastName: 'López' }]]);
  const membersById = new Map([['u2', 'Carlos Ruiz']]);
  assert.equal(resolveCaregiverFullName('u1', { caregiversById, membersById }), 'Ana López');
  assert.equal(resolveCaregiverFullName('u2', { caregiversById, membersById }), 'Carlos Ruiz');
  assert.equal(resolveCaregiverFullName('missing', { caregiversById, membersById }), 'Cuidador');
});

test('formatHandoverSummary does not invent a single relief on ties', () => {
  assert.equal(
    formatHandoverSummary({
      previousName: null,
      incomingName: 'Elena',
      incomingTime: '15:00',
      ambiguousPrevious: false,
      ambiguousIncoming: false,
    }),
    'Inicio de cobertura · Relevo: Elena a las 15:00',
  );
  assert.equal(
    formatHandoverSummary({
      previousName: 'Rosa',
      incomingName: null,
      incomingTime: null,
      ambiguousPrevious: false,
      ambiguousIncoming: false,
    }),
    'Recibe de Rosa · Fin de cobertura',
  );
  assert.equal(
    formatHandoverSummary({
      previousName: 'A',
      incomingName: 'B',
      incomingTime: '10:00',
      ambiguousPrevious: true,
      ambiguousIncoming: true,
    }),
    'Varios turnos previos · Varios relevos posibles',
  );
});

test('agenda time labels mark overnight and previous-day continuation', () => {
  const overnight = formatAgendaTimeLabels({
    shiftId: 's1',
    caregiverId: 'c1',
    startMinute: 22 * 60,
    endMinute: 1440,
    absoluteStartDate: '2026-11-16',
    absoluteStartTime: '22:00',
    absoluteEndDate: '2026-11-17',
    absoluteEndTime: '08:00',
    isOvernight: true,
    continuesFromPreviousDay: false,
    continuesToNextDay: true,
  });
  assert.equal(overnight.hint, '+1 día');

  const continuation = formatAgendaTimeLabels({
    shiftId: 's1',
    caregiverId: 'c1',
    startMinute: 0,
    endMinute: 8 * 60,
    absoluteStartDate: '2026-11-16',
    absoluteStartTime: '22:00',
    absoluteEndDate: '2026-11-17',
    absoluteEndTime: '08:00',
    isOvernight: true,
    continuesFromPreviousDay: true,
    continuesToNextDay: false,
  });
  assert.equal(continuation.hint, 'Continúa del día anterior');
  assert.equal(
    formatDetailSchedule({
      startDate: '2026-11-16',
      startTime: '22:00',
      endDate: '2026-11-17',
      endTime: '08:00',
    }).includes('+1 día'),
    true,
  );
  assert.equal(formatAssignmentTypeLabel('WEEKLY'), 'Patrón recurrente');
});

test('presentShiftWarning names the overlapping caregiver when known', () => {
  const message = presentShiftWarning(
    {
      kind: 'overlap',
      otherShiftId: 'other',
      date: '2026-11-16',
      draftLabel: '08:00–15:00',
      otherLabel: '08:00–15:00',
      message: 'raw',
    },
    'Ana López',
  );
  assert.match(message, /Ana López/);
  assert.match(message, /08:00–15:00/);
  assert.match(message, /2026-11-16/);
});

test('buildShiftAgenda groups by day, skips empty days and keeps overnight leftovers', () => {
  const morning = shift({
    id: 'm',
    caregiverId: 'c-morning',
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '08:00',
    endTime: '15:00',
  });
  const night = shift({
    id: 'n',
    caregiverId: 'c-night',
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '22:00',
    endTime: '06:00',
  });
  const lookup = {
    caregiversById: new Map([
      ['c-morning', { firstName: 'Ana', lastName: 'López' }],
      ['c-night', { firstName: 'Luis', lastName: 'Pérez' }],
    ]),
    membersById: new Map(),
  };
  const agenda = buildShiftAgenda({
    records: [morning, night],
    anchorDate: '2026-11-16',
    lookup,
  });
  const dates = agenda.map((group) => group.date);
  assert.ok(dates.includes('2026-11-16'));
  assert.ok(dates.includes('2026-11-17'));
  assert.equal(dates.includes('2026-11-18'), false);

  const monday = agenda.find((group) => group.date === '2026-11-16');
  const tuesday = agenda.find((group) => group.date === '2026-11-17');
  assert.equal(monday.rows.length, 2);
  assert.equal(tuesday.rows.length, 1);
  assert.equal(tuesday.rows[0].shiftId, 'n');
  assert.equal(tuesday.rows[0].key, 'n|2026-11-16|2026-11-17');
  assert.equal(tuesday.rows[0].timeHint, 'Continúa del día anterior');
  // Overnight gap after morning: no false relief to the night shift.
  assert.equal(monday.rows[0].handoverLine, 'Inicio de cobertura · Fin de cobertura');
  assert.equal(monday.rows[1].handoverLine, 'Inicio de cobertura · Fin de cobertura');

  const range = agendaRangeLabel('2026-11-16');
  assert.equal(range.start, '2026-11-16');
  assert.equal(range.end, '2026-11-22');
});

test('buildShiftAgenda only shows contiguous handovers and breaks overnight gaps', () => {
  // Tue Carlos 08–15, Laura 15–22; Wed Carlos 08–15 (gap overnight after Laura).
  const carlosTue = shift({
    id: 'carlos-tue',
    caregiverId: 'carlos',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    startTime: '08:00',
    endTime: '15:00',
  });
  const lauraTue = shift({
    id: 'laura-tue',
    caregiverId: 'laura',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    startTime: '15:00',
    endTime: '22:00',
  });
  const carlosWed = shift({
    id: 'carlos-wed',
    caregiverId: 'carlos',
    assignmentType: 'ONCE',
    startDate: '2026-11-18',
    startTime: '08:00',
    endTime: '15:00',
  });
  const lookup = {
    caregiversById: new Map([
      ['carlos', { firstName: 'Carlos', lastName: 'Ruiz' }],
      ['laura', { firstName: 'Laura', lastName: 'Díaz' }],
    ]),
    membersById: new Map(),
  };
  const agenda = buildShiftAgenda({
    records: [carlosTue, lauraTue, carlosWed],
    anchorDate: '2026-11-17',
    lookup,
  });
  const tuesday = agenda.find((group) => group.date === '2026-11-17');
  const wednesday = agenda.find((group) => group.date === '2026-11-18');
  assert.equal(tuesday.rows.length, 2);
  assert.equal(
    tuesday.rows.find((row) => row.shiftId === 'carlos-tue').handoverLine,
    'Inicio de cobertura · Relevo: Laura Díaz a las 15:00',
  );
  assert.equal(
    tuesday.rows.find((row) => row.shiftId === 'laura-tue').handoverLine,
    'Recibe de Carlos Ruiz · Fin de cobertura',
  );
  assert.equal(wednesday.rows.length, 1);
  assert.equal(wednesday.rows[0].handoverLine, 'Inicio de cobertura · Fin de cobertura');
});

test('buildShiftAgenda keeps contiguous overnight relief at the shared boundary', () => {
  const night = shift({
    id: 'night',
    caregiverId: 'nuria',
    assignmentType: 'ONCE',
    startDate: '2026-11-16',
    startTime: '22:00',
    endTime: '06:00',
  });
  const morning = shift({
    id: 'morning',
    caregiverId: 'marco',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    startTime: '06:00',
    endTime: '14:00',
  });
  const lookup = {
    caregiversById: new Map([
      ['nuria', { firstName: 'Nuria', lastName: 'Sanz' }],
      ['marco', { firstName: 'Marco', lastName: 'Gil' }],
    ]),
    membersById: new Map(),
  };
  const agenda = buildShiftAgenda({
    records: [night, morning],
    anchorDate: '2026-11-16',
    lookup,
  });
  const monday = agenda.find((group) => group.date === '2026-11-16');
  const tuesday = agenda.find((group) => group.date === '2026-11-17');
  const nightRow = monday.rows.find((row) => row.shiftId === 'night');
  const morningRow = tuesday.rows.find(
    (row) => row.shiftId === 'morning' && !row.continuesFromPreviousDay,
  );
  assert.equal(nightRow.handoverLine, 'Inicio de cobertura · Relevo: Marco Gil a las 06:00');
  assert.equal(morningRow.handoverLine, 'Recibe de Nuria Sanz · Fin de cobertura');
  // Absolute minutes across midnight: night ends where morning starts.
  const nightEnd = dateToDayIndex('2026-11-17') * 1440 + 6 * 60;
  assert.equal(
    isContiguousHandover(
      nightEnd - 8 * 60,
      nightEnd,
      { startMinute: nightEnd, endMinute: nightEnd + 8 * 60 },
      'incoming',
    ),
    true,
  );
  assert.equal(
    isContiguousHandover(
      nightEnd,
      nightEnd + 8 * 60,
      { startMinute: nightEnd - 8 * 60, endMinute: nightEnd },
      'previous',
    ),
    true,
  );
});

test('save confirmation key changes when warnings change after sync', () => {
  const draft = {
    caregiverId: 'c1',
    assignmentType: 'ONCE',
    startDate: '2026-11-17',
    endDate: null,
    weekDays: null,
    startTime: '08:00',
    endTime: '15:00',
    notes: null,
  };
  const first = [
    {
      kind: 'overlap',
      otherShiftId: 'a',
      date: '2026-11-17',
      draftLabel: '08:00–15:00',
      otherLabel: '08:00–15:00',
      message: 'raw',
    },
  ];
  const afterSync = [
    {
      kind: 'overlap',
      otherShiftId: 'b',
      date: '2026-11-17',
      draftLabel: '08:00–15:00',
      otherLabel: '10:00–12:00',
      message: 'raw',
    },
  ];
  const key1 = buildShiftSaveConfirmKey(draft, first);
  const key2 = buildShiftSaveConfirmKey(draft, afterSync);
  assert.notEqual(key1, key2);
  assert.equal(buildShiftSaveConfirmKey(draft, first), key1);
  assert.notEqual(fingerprintShiftWarnings(first), fingerprintShiftWarnings(afterSync));
  const draftChanged = { ...draft, endTime: '16:00' };
  assert.notEqual(buildShiftSaveConfirmKey(draftChanged, first), key1);
});
