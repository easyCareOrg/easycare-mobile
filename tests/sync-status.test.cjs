const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { getSyncPresentation } = loadTypescript('src/sync/statusPresentation.ts');
const { ColdStartTracker } = loadTypescript('src/api/coldStart.ts');

const state = (patch = {}) => ({
  connection: 'online',
  status: 'synced',
  pendingCount: 0,
  lastSyncedAt: 1000,
  error: null,
  ...patch,
});

test('green requires confirmed synchronization, a reachable server and no pending records', () => {
  assert.equal(getSyncPresentation(state()).kind, 'connected');
  for (const patch of [
    { lastSyncedAt: null },
    { status: 'idle' },
    { status: 'syncing' },
    { pendingCount: null },
    { pendingCount: 2 },
    { connection: 'checking' },
  ])
    assert.notEqual(getSyncPresentation(state(patch)).kind, 'connected');
});

test('pending records remain visible with an online, offline or unreachable server', () => {
  const online = getSyncPresentation(state({ pendingCount: 2 }));
  assert.equal(online.label, '2 pendientes');
  assert.equal(online.pendingCount, 2);
  for (const connection of ['offline', 'unavailable']) {
    const result = getSyncPresentation(state({ connection, pendingCount: 2 }));
    assert.equal(result.pendingCount, 2);
    assert.match(result.pendingLabel, /2 cambios pendientes/);
    assert.notEqual(result.kind, 'connected');
  }
});

test('device connectivity is distinguished from server availability', () => {
  const offline = getSyncPresentation(state({ connection: 'offline' }));
  const unavailable = getSyncPresentation(state({ connection: 'unavailable' }));
  assert.equal(offline.label, 'Sin conexión');
  assert.equal(unavailable.label, 'Sin servidor');
  assert.notEqual(offline.deviceLabel, unavailable.deviceLabel);
  assert.notEqual(offline.serverLabel, unavailable.serverLabel);
});

test('a sync error is visible even with zero pending records and a previous success', () => {
  const result = getSyncPresentation(state({ status: 'error', error: 'Sin permisos' }));
  assert.equal(result.kind, 'error');
  assert.equal(result.label, 'Revisar');
  assert.equal(result.phaseLabel, 'Requiere revisión');
});

test('an unknown pending count is never presented as zero or as synchronized', () => {
  const result = getSyncPresentation(state({ pendingCount: null }));
  assert.equal(result.pendingCount, null);
  assert.match(result.pendingLabel, /Comprobando/);
  assert.notEqual(result.phaseLabel, 'Sincronizado');
  const storageError = getSyncPresentation(state({ status: 'error', pendingCount: null }));
  assert.equal(storageError.kind, 'error');
});

test('presentation changes do not mutate the shared synchronization state', () => {
  const snapshot = Object.freeze(state({ pendingCount: 1, status: 'pending' }));
  assert.equal(getSyncPresentation(snapshot).label, '1 pendiente');
  assert.equal(snapshot.status, 'pending');
});

test('coldStartTracker enters waking state after threshold and clears once server responds', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let currentTime = 10_000;
  const tracker = new ColdStartTracker({
    thresholdMs: 3_500,
    awakeTtlMs: 60_000,
    now: () => currentTime,
  });

  assert.equal(tracker.isServerLikelyCold(), true);
  const reqId = tracker.trackRequestStart();
  assert.equal(tracker.getSnapshot().isWakingUp, false);

  currentTime += 3_500;
  t.mock.timers.tick(3_500);
  assert.equal(tracker.getSnapshot().isWakingUp, true);
  assert.equal(tracker.getSnapshot().elapsedSeconds, 3);

  currentTime += 2_000;
  t.mock.timers.tick(2_000);
  assert.equal(tracker.getSnapshot().elapsedSeconds, 5);

  tracker.trackRequestEnd(reqId, true);
  assert.equal(tracker.getSnapshot().isWakingUp, false);
  assert.equal(tracker.getSnapshot().elapsedSeconds, 0);
  assert.equal(tracker.isServerLikelyCold(), false);
});
