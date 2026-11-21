const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const { buildAgendaTasksForDate, AGENDA_TASK_STATUS_LABELS } = loadTypescript(
  'src/domain/elderlyAgenda.ts',
);
const { CareMembership } = loadTypescript('src/database/models/index.ts');
const { isElderlyOnlyRoles, parseStoredRole } = loadTypescript('src/domain/roles.ts');
const { elderlyDoseStatusLabel } = loadTypescript('src/domain/elderlyMedication.ts');
const { resolveElderlyLinkingStatus } = loadTypescript('src/domain/elderlyLinkingStatus.ts');

function linkingInput(patch = {}) {
  return {
    activeElderlyId: null,
    connection: 'online',
    status: 'idle',
    lastSyncedAt: null,
    ...patch,
  };
}

test('ELDERLY is parsed in membership roles and stored session role', () => {
  assert.deepEqual(CareMembership.parseRoles('["ELDERLY"]'), ['ELDERLY']);
  assert.equal(CareMembership.formatRolesLabel(['ELDERLY']), 'Adulto mayor');
  assert.equal(parseStoredRole('ELDERLY'), 'ELDERLY');
  assert.equal(isElderlyOnlyRoles(['ELDERLY']), true);
  assert.equal(isElderlyOnlyRoles(['ELDERLY', 'CAREGIVER']), false);
});

test('elderly dose labels distinguish pending, recorded and not administered without relying on color', () => {
  assert.equal(elderlyDoseStatusLabel('PENDING'), 'Pendiente');
  assert.equal(elderlyDoseStatusLabel('ADMINISTERED'), 'Registrada');
  assert.equal(elderlyDoseStatusLabel('OMITTED'), 'No administrada');
  assert.equal(elderlyDoseStatusLabel('REFUSED'), 'No administrada');
});

test('agenda combines routine occurrences with daily_tasks; record wins; untimed last', () => {
  const routines = [
    {
      id: 'r1',
      title: 'Paseo',
      description: '20 minutos',
      scheduledTime: '10:00',
      rule: {
        recurrence: 'DAILY',
        specificDates: [],
        weekDays: [],
        monthDay: null,
        isEndOfMonth: false,
        startDate: '2026-11-01',
        endDate: null,
      },
    },
    {
      id: 'r2',
      title: 'Lectura',
      description: null,
      scheduledTime: null,
      rule: {
        recurrence: 'DAILY',
        specificDates: [],
        weekDays: [],
        monthDay: null,
        isEndOfMonth: false,
        startDate: '2026-11-01',
        endDate: null,
      },
    },
  ];
  const tasks = [
    {
      id: 't1',
      routineId: 'r1',
      title: 'Paseo',
      status: 'COMPLETED',
      scheduledDate: '2026-11-19',
    },
    {
      id: 't-standalone',
      routineId: null,
      title: 'Llamar al médico',
      status: 'PENDING',
      scheduledDate: '2026-11-19',
    },
  ];

  const items = buildAgendaTasksForDate('2026-11-19', routines, tasks);
  assert.equal(items.length, 3);
  assert.equal(items[0].title, 'Paseo');
  assert.equal(items[0].status, 'COMPLETED');
  assert.equal(items[0].scheduledTime, '10:00');
  assert.equal(items[1].title, 'Llamar al médico');
  assert.equal(items[2].title, 'Lectura');
  assert.equal(items[2].scheduledTime, null);
  assert.equal(items[2].status, 'PENDING');
  assert.equal(AGENDA_TASK_STATUS_LABELS.SKIPPED, 'Omitida');
});

test('first empty membership before and during pull is checking, not inactive', () => {
  assert.equal(resolveElderlyLinkingStatus(linkingInput()), 'checking');
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ status: 'idle', connection: 'checking' })),
    'checking',
  );
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ status: 'pending', connection: 'online' })),
    'checking',
  );
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ status: 'syncing', connection: 'online' })),
    'checking',
  );
  assert.equal(
    resolveElderlyLinkingStatus(
      linkingInput({ activeElderlyId: 'e1', status: 'syncing', lastSyncedAt: null }),
    ),
    'active',
  );
});

test('offline needs connection; unavailable or sync error is retriable, not inactive', () => {
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ connection: 'offline', status: 'idle' })),
    'needs_connection',
  );
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ connection: 'unavailable', status: 'idle' })),
    'sync_error',
  );
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ connection: 'unavailable', status: 'error' })),
    'sync_error',
  );
  assert.equal(
    resolveElderlyLinkingStatus(linkingInput({ connection: 'online', status: 'error' })),
    'sync_error',
  );
});

test('empty membership after successful download is inactive invitation', () => {
  assert.equal(
    resolveElderlyLinkingStatus(
      linkingInput({ lastSyncedAt: 1_700_000_000_000, status: 'synced', connection: 'online' }),
    ),
    'inactive',
  );
  assert.equal(
    resolveElderlyLinkingStatus(
      linkingInput({
        lastSyncedAt: 1_700_000_000_000,
        connection: 'offline',
        status: 'idle',
      }),
    ),
    'inactive',
  );
});
