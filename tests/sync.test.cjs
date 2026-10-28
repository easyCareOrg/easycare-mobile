const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { Database } = require('@nozbe/watermelondb');
const LokiJSAdapter = require('@nozbe/watermelondb/adapters/lokijs').default;
const { synchronize } = require('@nozbe/watermelondb/sync');
const { LokiMemoryAdapter } = require('lokijs');
const { loadTypescript } = require('./load-typescript.cjs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();

const { SyncManager } = loadTypescript('src/sync/SyncManager.ts');
const { countPendingChanges } = loadTypescript('src/database/pendingChanges.ts');

const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');
const flush = () => new Promise(setImmediate);
const emptyChanges = () => ({ created: [], updated: [], deleted: [] });

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

function createDatabase() {
  return new Database({
    adapter: new LokiJSAdapter({
      schema,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
}

function createLog(database, notes = 'Registro offline') {
  return database.write(() =>
    database.get('log_entries').create((log) => {
      log._raw.id = randomUUID();
      log.elderlyId = randomUUID();
      log.caregiverId = randomUUID();
      log.category = 'GENERAL';
      log.notes = notes;
      log.recordedAt = new Date();
    }),
  );
}

function createServer(database) {
  const received = new Map();
  let timestamp = 1_000;
  return {
    received,
    async synchronize() {
      await synchronize({
        database,
        pullChanges: async () => ({ changes: {}, timestamp: ++timestamp }),
        pushChanges: async ({ changes }) => {
          const logs = changes.log_entries ?? emptyChanges();
          for (const log of [...logs.created, ...logs.updated]) received.set(log.id, log);
          for (const id of logs.deleted) received.delete(id);
        },
      });
    },
  };
}

function managerFor(t, options = {}) {
  const database = options.database ?? createDatabase();
  const server = createServer(database);
  const manager = new SyncManager({
    countPending: () => countPendingChanges(database),
    checkConnection: async () => {},
    synchronize: () => server.synchronize(),
    classifyError: (error) => error.kind ?? 'permanent',
    ...options.dependencies,
  });
  t.after(() => manager.stop());
  return { database, server, manager };
}

test('offline writes survive session restart and reconnect syncs without a manual action', async (t) => {
  const { database, server, manager } = managerFor(t);
  const log = await createLog(database);
  manager.setNetworkConnected(false);
  manager.start();
  await flush();
  assert.equal(manager.getSnapshot().pendingCount, 1);
  assert.equal(manager.getSnapshot().connection, 'offline');
  assert.equal(server.received.size, 0);

  manager.stop();

  manager.start();
  await flush();
  assert.equal((await database.get('log_entries').find(log.id)).notes, 'Registro offline');
  manager.setNetworkConnected(true);
  await manager.waitForIdle();
  assert.equal(server.received.get(log.id).notes, 'Registro offline');
  assert.equal(manager.getSnapshot().pendingCount, 0);
  assert.equal(manager.getSnapshot().status, 'synced');
});

test('failed push preserves pending records and automatic retry sends them once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const database = createDatabase();
  const received = new Map();
  let attempts = 0;
  const { manager } = managerFor(t, {
    database,
    dependencies: {
      synchronize: () =>
        synchronize({
          database,
          pullChanges: async () => ({ changes: {}, timestamp: Date.now() }),
          pushChanges: async ({ changes }) => {
            attempts += 1;
            if (attempts === 1) throw { kind: 'network' };
            for (const log of changes.log_entries.created) received.set(log.id, log);
          },
        }),
    },
  });
  await createLog(database);
  manager.start();
  await manager.waitForIdle();
  assert.equal(manager.getSnapshot().connection, 'unavailable');
  assert.equal(await countPendingChanges(database), 1);
  manager.poll();
  assert.equal(attempts, 1, 'polling must respect retry backoff');
  t.mock.timers.tick(5_000);
  await manager.waitForIdle();
  assert.equal(received.size, 1);
  assert.equal(manager.getSnapshot().status, 'synced');
});

test('pending counts include creations, updates and deleted tombstones across tables', async () => {
  const database = createDatabase();
  const server = createServer(database);
  const edited = await createLog(database, 'Editar');
  const deleted = await createLog(database, 'Borrar');
  await server.synchronize();
  assert.equal(await countPendingChanges(database), 0);
  await database.write(async () => {
    await edited.update((log) => (log.notes = 'Actualizado'));
    await deleted.markAsDeleted();
    await database.get('incidents').create((incident) => {
      incident.description = 'Incidencia pendiente';
    });
  });
  await createLog(database, 'Nuevo');
  assert.equal(await countPendingChanges(database), 4);
});

test('writes during upload remain pending and are sent in a subsequent pass', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const database = createDatabase();
  const gate = deferred();
  const enteredPush = deferred();
  let pushes = 0;
  const received = new Map();
  const { manager } = managerFor(t, {
    database,
    dependencies: {
      synchronize: () =>
        synchronize({
          database,
          pullChanges: async () => ({ changes: {}, timestamp: Date.now() }),
          pushChanges: async ({ changes }) => {
            pushes += 1;
            if (pushes === 1) {
              enteredPush.resolve();
              await gate.promise;
            }
            for (const log of changes.log_entries.created) received.set(log.id, log);
          },
        }),
    },
  });
  await createLog(database, 'Primero');
  manager.start();
  await enteredPush.promise;
  await createLog(database, 'Durante envío');
  gate.resolve();
  await manager.waitForIdle();
  assert.equal(manager.getSnapshot().status, 'pending');
  assert.equal(manager.getSnapshot().pendingCount, 1);
  t.mock.timers.tick(500);
  await manager.waitForIdle();
  assert.equal(received.size, 2);
  assert.equal(manager.getSnapshot().status, 'synced');
});

test('concurrent triggers share one sync and late results cannot update a logged-out session', async (t) => {
  const gate = deferred();
  let calls = 0;
  let signal;
  const { manager } = managerFor(t, {
    dependencies: {
      synchronize: async (currentSignal) => {
        signal = currentSignal;
        calls += 1;
        await gate.promise;
      },
    },
  });
  manager.start();
  await flush();
  const first = manager.requestSync();
  const second = manager.requestSync();
  assert.equal(calls, 1);
  manager.stop();
  assert.equal(signal.aborted, true);
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(manager.getSnapshot().status, 'idle');
  assert.equal(manager.getSnapshot().lastSyncedAt, null);
});

test('network loss cancels a run and reconnection starts a fresh run automatically', async (t) => {
  const gate = deferred();
  let calls = 0;
  const { manager } = managerFor(t, {
    dependencies: {
      synchronize: async () => {
        calls += 1;
        if (calls === 1) await gate.promise;
      },
    },
  });
  manager.start();
  await flush();
  manager.setNetworkConnected(false);
  manager.setNetworkConnected(true);
  gate.resolve();
  await flush();
  await manager.waitForIdle();
  assert.equal(calls, 2);
  assert.equal(manager.getSnapshot().status, 'synced');
});

test('background and logged-out clients do not initiate sync; foreground resumes it', async (t) => {
  let calls = 0;
  const { manager } = managerFor(t, {
    dependencies: { synchronize: async () => calls++ },
  });
  manager.setActive(false);
  manager.start();
  await manager.requestSync();
  assert.equal(calls, 0);
  manager.setActive(true);
  await manager.waitForIdle();
  assert.equal(calls, 1);
  manager.stop();
  manager.setActive(true);
  manager.setNetworkConnected(true);
  await manager.requestSync();
  assert.equal(calls, 1);
});

test('WatermelonDB reconciles remote fields while retaining locally edited fields', async () => {
  const database = createDatabase();
  const id = randomUUID();
  const remote = {
    id,
    elderly_id: randomUUID(),
    caregiver_id: randomUUID(),
    category: 'GENERAL',
    notes: 'Nota original',
    recorded_at: 1_000,
    created_at: 1_000,
    updated_at: 1_000,
  };
  await synchronize({
    database,
    pullChanges: async () => ({
      changes: { log_entries: { ...emptyChanges(), created: [remote] } },
      timestamp: 1_000,
    }),
  });
  const log = await database.get('log_entries').find(id);
  await database.write(() => log.update((record) => (record.notes = 'Editado offline')));
  let pushed;
  await synchronize({
    database,
    pullChanges: async () => ({
      changes: {
        log_entries: {
          ...emptyChanges(),
          updated: [
            { ...remote, category: 'INCIDENT', notes: 'Editado remoto', updated_at: 2_000 },
          ],
        },
      },
      timestamp: 2_000,
    }),
    pushChanges: async ({ changes }) => (pushed = changes.log_entries.updated[0]),
  });
  assert.equal(log.notes, 'Editado offline');
  assert.equal(log.category, 'INCIDENT');
  assert.equal(pushed.notes, 'Editado offline');
  assert.equal(await countPendingChanges(database), 0);
});

test('a backend error with zero pending writes is not reported as synchronized', async (t) => {
  const { manager } = managerFor(t, {
    dependencies: {
      checkConnection: async () => {
        throw { kind: 'network' };
      },
    },
  });
  manager.start();
  await manager.waitForIdle();
  assert.equal(manager.getSnapshot().pendingCount, 0);
  assert.equal(manager.getSnapshot().status, 'error');
  assert.equal(manager.getSnapshot().lastSyncedAt, null);
});

test('session expiration keeps pending data and does not retry a rejected token', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const { database, manager } = managerFor(t, {
    dependencies: {
      synchronize: async () => {
        calls++;
        throw { kind: 'unauthorized' };
      },
    },
  });
  await createLog(database);
  manager.start();
  await manager.waitForIdle();
  assert.equal(await countPendingChanges(database), 1);
  assert.match(manager.getSnapshot().error, /sesión/);
  t.mock.timers.tick(60_000);
  manager.poll();
  await flush();
  assert.equal(calls, 1);
});

test('local database events immediately invalidate synced state and schedule an upload', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { database, server, manager } = managerFor(t);
  manager.start();
  await manager.waitForIdle();
  const subscription = database
    .withChangesForTables(Object.keys(database.schema.tables))
    .subscribe(() => manager.notifyLocalChanges());
  t.after(() => subscription.unsubscribe());
  const log = await createLog(database);
  assert.notEqual(manager.getSnapshot().status, 'synced');
  t.mock.timers.tick(500);
  await flush();
  await manager.waitForIdle();
  assert.equal(server.received.get(log.id).notes, 'Registro offline');
  assert.equal(manager.getSnapshot().status, 'synced');
});

test('storage read failures cannot produce a green synchronized state', async (t) => {
  let requests = 0;
  const { manager } = managerFor(t, {
    dependencies: {
      countPending: async () => {
        throw new Error('Storage unavailable');
      },
      synchronize: async () => requests++,
    },
  });
  manager.start();
  await manager.waitForIdle();
  assert.equal(manager.getSnapshot().pendingCount, null);
  assert.equal(manager.getSnapshot().status, 'error');
  assert.match(manager.getSnapshot().error, /almacenamiento/);
  assert.equal(requests, 0);
});
