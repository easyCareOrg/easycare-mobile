const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const { SyncManager } = loadTypescript('src/sync/SyncManager.ts');
const flush = () => new Promise(setImmediate);

/** In-memory stand-in for `database.localStorage`, which survives a "restart" of the manager. */
function memoryStore(initial = null) {
  const state = { value: initial, saves: 0 };
  return {
    state,
    store: {
      load: async () => state.value,
      save: async (syncedAt) => {
        state.value = syncedAt;
        state.saves += 1;
      },
      clear: async () => {
        state.value = null;
      },
    },
  };
}

function managerWith(t, store, dependencies = {}) {
  const manager = new SyncManager({
    countPending: async () => 0,
    checkConnection: async () => {},
    synchronize: async () => {},
    classifyError: (error) => error.kind ?? 'permanent',
    lastSyncStore: store,
    ...dependencies,
  });
  t.after(() => manager.stop());
  return manager;
}

test('a successful sync stores the device time and a restarted app shows it while offline', async (t) => {
  const { state, store } = memoryStore();
  t.mock.timers.enable({ apis: ['Date'], now: 1_700_000_000_000 });
  const first = managerWith(t, store);
  await first.whenLastSyncLoaded();
  first.start();
  await first.waitForIdle();
  assert.equal(first.getSnapshot().lastSyncedAt, 1_700_000_000_000);
  assert.equal(state.value, 1_700_000_000_000);

  first.stop();
  assert.equal(first.getSnapshot().lastSyncedAt, 1_700_000_000_000, 'stop() keeps the time');

  t.mock.timers.tick(3_600_000);
  const restarted = managerWith(t, store);
  await restarted.whenLastSyncLoaded();
  restarted.setNetworkConnected(false);
  restarted.start();
  await flush();
  const snapshot = restarted.getSnapshot();
  assert.equal(snapshot.connection, 'offline');
  assert.equal(snapshot.lastSyncedAt, 1_700_000_000_000, 'exactly the last sync before going offline');
  assert.notEqual(snapshot.status, 'synced', 'a stored time is not a sync of this session');
});

test('pause and failed syncs never change the stored time', async (t) => {
  const { state, store } = memoryStore(1_000);
  let fail = false;
  const manager = managerWith(t, store, {
    synchronize: async () => {
      if (fail) throw { kind: 'network' };
    },
  });
  await manager.whenLastSyncLoaded();
  assert.equal(manager.getSnapshot().lastSyncedAt, 1_000);
  manager.pause();
  assert.equal(manager.getSnapshot().lastSyncedAt, 1_000);

  fail = true;
  manager.start();
  await manager.waitForIdle();
  manager.pause();
  assert.equal(manager.getSnapshot().status, 'error');
  assert.equal(manager.getSnapshot().lastSyncedAt, 1_000);
  assert.equal(state.value, 1_000);
  assert.equal(state.saves, 0);
});

test('resetting the local database forgets the time, even if the initial load is still running', async (t) => {
  let releaseLoad;
  const state = { value: 5_000 };
  const store = {
    load: () => new Promise((resolve) => (releaseLoad = () => resolve(state.value))),
    save: async (value) => (state.value = value),
    clear: async () => (state.value = null),
  };
  const manager = managerWith(t, store);
  await manager.forgetLastSync();
  releaseLoad();
  await manager.whenLastSyncLoaded();
  assert.equal(manager.getSnapshot().lastSyncedAt, null);
  assert.equal(state.value, null);
});

test('external successful syncs refresh the time only while sync is enabled', async (t) => {
  const { state, store } = memoryStore();
  const manager = managerWith(t, store, {
    synchronize: () => new Promise(() => {}),
    checkConnection: () => new Promise(() => {}),
  });
  await manager.whenLastSyncLoaded();
  manager.markSynced(2_000);
  assert.equal(manager.getSnapshot().lastSyncedAt, null, 'ignored before start / after logout');

  manager.setActive(false);
  manager.start();
  manager.markSynced(3_000);
  assert.equal(manager.getSnapshot().lastSyncedAt, 3_000);
  assert.equal(state.value, 3_000);
  manager.markSynced(2_500);
  assert.equal(manager.getSnapshot().lastSyncedAt, 3_000, 'never moves backwards');
});

test('without a store the manager keeps its previous in-memory behaviour', async (t) => {
  const manager = managerWith(t, undefined);
  await manager.whenLastSyncLoaded();
  assert.equal(manager.getSnapshot().lastSyncedAt, null);
  manager.start();
  await manager.waitForIdle();
  assert.equal(typeof manager.getSnapshot().lastSyncedAt, 'number');
});
