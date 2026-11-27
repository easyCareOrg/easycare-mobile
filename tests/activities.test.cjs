const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  buildActivitiesForDate,
  formatActivityHeaderDate,
  formatActivityPillLabel,
  getActivityDayRelation,
  validateStandaloneTaskTitle,
} = loadTypescript('src/domain/activities.ts');

const DAILY_RULE = {
  recurrence: 'DAILY',
  specificDates: [],
  weekDays: [],
  monthDay: null,
  isEndOfMonth: false,
  startDate: '2026-11-01',
  endDate: null,
};

test('day relation and Spanish labels match Figma formatting', () => {
  assert.equal(getActivityDayRelation('2026-11-10', '2026-11-11'), 'past');
  assert.equal(getActivityDayRelation('2026-11-11', '2026-11-11'), 'today');
  assert.equal(getActivityDayRelation('2026-11-12', '2026-11-11'), 'future');

  assert.equal(formatActivityHeaderDate('2026-11-11'), 'Miércoles 11 de noviembre');
  assert.equal(formatActivityPillLabel('2026-11-11', '2026-11-11'), 'Hoy');
  assert.equal(formatActivityPillLabel('2026-11-10', '2026-11-11'), 'Ayer');
  assert.equal(formatActivityPillLabel('2026-11-12', '2026-11-11'), 'Mañana');
  assert.equal(formatActivityPillLabel('2026-11-19', '2026-11-11'), 'Jue 19 nov');
});

test('today orders pending first then resolved, computes real percentage, and keeps standalone tasks', () => {
  const routines = [
    {
      id: 'r-breakfast',
      title: 'Preparar Desayuno',
      description: null,
      scheduledTime: '08:00',
      isCritical: false,
      rule: DAILY_RULE,
    },
    {
      id: 'r-hygiene',
      title: 'Aseo personal',
      description: 'Utilizar shampoo para piel atópica.',
      scheduledTime: '09:00',
      isCritical: true,
      rule: DAILY_RULE,
    },
    {
      id: 'r-glucose',
      title: 'Control glucemia',
      description: 'Medir glucosa antes de comer.',
      scheduledTime: '13:00',
      isCritical: true,
      rule: DAILY_RULE,
    },
    {
      id: 'r-walk',
      title: 'Paseo de media mañana',
      description: null,
      scheduledTime: '11:00',
      isCritical: false,
      rule: DAILY_RULE,
    },
  ];

  const tasks = [
    {
      id: 't1',
      routineId: 'r-breakfast',
      title: 'Preparar Desayuno',
      scheduledDate: '2026-11-11',
      status: 'COMPLETED',
      completedAt: new Date('2026-11-11T08:10:00Z'),
      notes: null,
    },
    {
      id: 't2',
      routineId: 'r-hygiene',
      title: 'Aseo personal',
      scheduledDate: '2026-11-11',
      status: 'PENDING',
      completedAt: null,
      notes: null,
    },
    {
      id: 't3',
      routineId: 'r-glucose',
      title: 'Control glucemia',
      scheduledDate: '2026-11-11',
      status: 'COMPLETED',
      completedAt: new Date('2026-11-11T13:05:00Z'),
      notes: '105 mg/dL',
    },
    {
      id: 't4',
      routineId: 'r-walk',
      title: 'Paseo de media mañana',
      scheduledDate: '2026-11-11',
      status: 'PENDING',
      completedAt: null,
      notes: null,
    },
    {
      id: 't5-standalone',
      routineId: null,
      title: 'Llamar a farmacia',
      scheduledDate: '2026-11-11',
      status: 'PENDING',
      completedAt: null,
      notes: 'Preguntar por receta',
    },
  ];

  const summary = buildActivitiesForDate('2026-11-11', '2026-11-11', routines, tasks);
  assert.equal(summary.relation, 'today');
  assert.equal(summary.totalCount, 5);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.percent, 40);
  assert.deepEqual(
    summary.items.map((item) => item.title),
    [
      'Aseo personal',
      'Paseo de media mañana',
      'Llamar a farmacia',
      'Preparar Desayuno',
      'Control glucemia',
    ],
  );
  assert.equal(summary.items[2].isStandalone, true);
  assert.equal(summary.items[2].isVirtual, false);
});

test('past dates only return persisted daily_tasks; future dates project routines without duplicating persisted rows', () => {
  const routines = [
    {
      id: 'r1',
      title: 'Aseo personal',
      description: 'Jabón suave',
      scheduledTime: '09:00',
      isCritical: false,
      rule: DAILY_RULE,
    },
    {
      id: 'r2',
      title: 'Paseo',
      description: null,
      scheduledTime: '11:00',
      isCritical: false,
      rule: DAILY_RULE,
    },
  ];

  const pastSummary = buildActivitiesForDate('2026-11-10', '2026-11-11', routines, []);
  assert.equal(pastSummary.relation, 'past');
  assert.equal(pastSummary.items.length, 0);
  assert.equal(pastSummary.percent, 0);

  const futureTasks = [
    {
      id: 't-future-r1',
      routineId: 'r1',
      title: 'Aseo personal',
      scheduledDate: '2026-11-12',
      status: 'PENDING',
      completedAt: null,
      notes: null,
    },
    {
      id: 't-future-standalone',
      routineId: null,
      title: 'Recoger analítica',
      scheduledDate: '2026-11-12',
      status: 'PENDING',
      completedAt: null,
      notes: null,
    },
  ];

  const futureSummary = buildActivitiesForDate('2026-11-12', '2026-11-11', routines, futureTasks);
  assert.equal(futureSummary.relation, 'future');
  assert.equal(futureSummary.items.length, 3);
  assert.deepEqual(
    futureSummary.items.map((item) => ({ title: item.title, isVirtual: item.isVirtual })),
    [
      { title: 'Aseo personal', isVirtual: false },
      { title: 'Paseo', isVirtual: true },
      { title: 'Recoger analítica', isVirtual: false },
    ],
  );
});

test('validateStandaloneTaskTitle enforces non-empty and max length', () => {
  assert.ok(validateStandaloneTaskTitle('   '));
  assert.equal(validateStandaloneTaskTitle('Preparar merienda'), null);
  assert.ok(validateStandaloneTaskTitle('a'.repeat(121)));
});
