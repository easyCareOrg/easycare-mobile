const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { caregiverHomeSummary, selectLatestVitalSignsByType } = loadTypescript(
  'src/domain/caregiverHome.ts',
);

function task(id, elderlyId, status, scheduledTime = null) {
  return { task: { id, elderlyId, status }, title: id, scheduledTime };
}

function dose(key, elderlyId, status, scheduledTime) {
  return { key, prescription: { elderlyId }, status, scheduledTime };
}

function audio(id, elderlyId, recordedAt) {
  return {
    id,
    elderlyId,
    audioUrl: `file:///audios/${id}.m4a`,
    localAudioPath: `file:///audios/${id}.m4a`,
    urlType: 'LOCAL',
    processingStatus: 'COMPLETED',
    transcriptionText: `Relevo ${id}`,
    recordedAt,
  };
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
  assert.equal(summary.remainingPendingTaskCount, 2);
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
    [audio('audio-a', 'person-a', new Date('2026-11-15T08:00:00Z'))],
  );
  assert.equal(summary.completed, 0);
  assert.equal(summary.total, 0);
  assert.equal(summary.percent, 0);
  assert.equal(summary.upcomingTasks.length, 0);
  assert.equal(summary.remainingPendingTaskCount, 0);
  assert.equal(summary.nextTask, null);
  assert.equal(summary.pendingDose, null);
  assert.equal(summary.pendingDoseCount, 0);
  assert.equal(summary.latestHandoverAudio, null);
});

test('shift summary selects the latest handover audio and next pending task for the selected person', () => {
  const audios = [
    audio('older-a', 'person-a', new Date('2026-11-15T08:00:00Z')),
    audio('newest-b', 'person-b', new Date('2026-11-15T18:00:00Z')),
    audio('latest-a', 'person-a', new Date('2026-11-15T14:00:00Z')),
  ];
  const tasks = [
    task('later', 'person-a', 'PENDING', '19:30'),
    task('next', 'person-a', 'PENDING', '17:00'),
    task('done', 'person-a', 'COMPLETED', '09:00'),
  ];
  const summary = caregiverHomeSummary('person-a', tasks, [], audios);
  assert.equal(summary.latestHandoverAudio.id, 'latest-a');
  assert.equal(summary.nextTask.task.id, 'next');
});

test('featuredDoses prioritizes pending doses first and fills up to three with latest resolved', () => {
  const doses = [
    dose('taken-early', 'person-a', 'ADMINISTERED', 600),
    dose('taken-mid', 'person-a', 'ADMINISTERED', 700),
    dose('taken-late', 'person-a', 'ADMINISTERED', 750),
    dose('pending-one', 'person-a', 'PENDING', 800),
    dose('other-person', 'person-b', 'PENDING', 500),
  ];
  const summary = caregiverHomeSummary('person-a', [], doses);
  assert.deepEqual(
    summary.featuredDoses.map((item) => item.key),
    ['pending-one', 'taken-late', 'taken-mid'],
  );
});

test('homeTasks lists pending tasks first then resolved tasks up to five', () => {
  const tasks = [
    task('done-2', 'person-a', 'COMPLETED', '09:00'),
    task('done-1', 'person-a', 'COMPLETED', '07:00'),
    task('done-3', 'person-a', 'COMPLETED', '10:00'),
    task('pending-2', 'person-a', 'PENDING', '12:00'),
    task('pending-1', 'person-a', 'PENDING', '08:00'),
    task('pending-3', 'person-a', 'PENDING', '15:00'),
    task('other-person', 'person-b', 'PENDING', '06:00'),
  ];
  const summary = caregiverHomeSummary('person-a', tasks, []);
  assert.deepEqual(
    summary.homeTasks.map(({ task: item }) => item.id),
    ['pending-1', 'pending-2', 'pending-3', 'done-1', 'done-2'],
  );
});

test('selectLatestVitalSignsByType returns newest measurement per vital type for selected elderly', () => {
  const vitals = [
    {
      id: 'temp-old',
      elderlyId: 'person-a',
      type: 'TEMPERATURE',
      measuredAt: new Date('2026-11-16T08:00:00Z'),
    },
    {
      id: 'hr-new',
      elderlyId: 'person-a',
      type: 'HEART_RATE',
      measuredAt: new Date('2026-11-16T10:05:00Z'),
    },
    {
      id: 'temp-new',
      elderlyId: 'person-a',
      type: 'TEMPERATURE',
      measuredAt: new Date('2026-11-16T10:00:00Z'),
    },
    {
      id: 'bp-new',
      elderlyId: 'person-a',
      type: 'BLOOD_PRESSURE',
      measuredAt: new Date('2026-11-16T10:10:00Z'),
    },
    {
      id: 'other-person',
      elderlyId: 'person-b',
      type: 'GLUCOSE',
      measuredAt: new Date('2026-11-16T12:00:00Z'),
    },
  ];

  const latest = selectLatestVitalSignsByType('person-a', vitals);
  assert.deepEqual(
    latest.map((item) => item.id),
    ['bp-new', 'hr-new', 'temp-new'],
  );
});
