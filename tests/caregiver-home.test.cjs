const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { caregiverHomeSummary } = loadTypescript('src/domain/caregiverHome.ts');

function task(id, elderlyId, status, scheduledTime = null) {
  return { task: { id, elderlyId, status }, title: id, scheduledTime };
}

function dose(key, elderlyId, status, scheduledTime) {
  return { key, prescription: { elderlyId }, status, scheduledTime };
}

test('daily progress belongs to the selected person and skipped tasks do not count as completed', () => {
  const summary = caregiverHomeSummary(
    'person-a',
    [
      task('done-1', 'person-a', 'COMPLETED'),
      task('done-2', 'person-a', 'COMPLETED'),
      task('skipped', 'person-a', 'SKIPPED'),
      task('pending-1', 'person-a', 'PENDING'),
      task('pending-2', 'person-a', 'PENDING'),
      task('other-person', 'person-b', 'COMPLETED'),
    ],
    [],
  );
  assert.equal(summary.completed, 2);
  assert.equal(summary.total, 5);
  assert.equal(summary.percent, 40);
});

test('upcoming tasks keep overdue pending work visible, sort by time and limit the preview to three', () => {
  const tasks = [
    task('night', 'person-a', 'PENDING', '21:00'),
    task('no-time', 'person-a', 'PENDING'),
    task('afternoon', 'person-a', 'PENDING', '14:30'),
    task('morning', 'person-a', 'PENDING', '11:00'),
    task('overdue', 'person-a', 'PENDING', '08:00'),
    task('done', 'person-a', 'COMPLETED', '07:00'),
    task('skipped', 'person-a', 'SKIPPED', '06:00'),
    task('other-person', 'person-b', 'PENDING', '05:00'),
  ];
  const originalOrder = tasks.map(({ task }) => task.id);
  const summary = caregiverHomeSummary('person-a', tasks, []);
  assert.deepEqual(
    Array.from(summary.upcomingTasks, ({ task }) => task.id),
    ['overdue', 'morning', 'afternoon'],
  );
  assert.deepEqual(
    tasks.map(({ task }) => task.id),
    originalOrder,
  );
});

test('medication preview chooses the earliest pending dose for the selected person', () => {
  const doses = [
    dose('later', 'person-a', 'PENDING', 1400),
    dose('taken', 'person-a', 'ADMINISTERED', 600),
    dose('omitted', 'person-a', 'OMITTED', 650),
    dose('refused', 'person-a', 'REFUSED', 700),
    dose('next', 'person-a', 'PENDING', 800),
    dose('other-person', 'person-b', 'PENDING', 500),
  ];
  const summary = caregiverHomeSummary('person-a', [], doses);
  assert.equal(summary.pendingDose.key, 'next');
  assert.equal(summary.pendingDoseCount, 2);
  assert.equal(doses[0].key, 'later');
});

test('empty or unavailable person never inherits another person counts or medication', () => {
  const summary = caregiverHomeSummary(
    'unavailable',
    [task('done', 'person-a', 'COMPLETED')],
    [dose('pending', 'person-a', 'PENDING', 800)],
  );
  assert.equal(summary.completed, 0);
  assert.equal(summary.total, 0);
  assert.equal(summary.percent, 0);
  assert.equal(summary.upcomingTasks.length, 0);
  assert.equal(summary.pendingDose, null);
  assert.equal(summary.pendingDoseCount, 0);
});
