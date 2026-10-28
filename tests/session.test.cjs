const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Database } = require('@nozbe/watermelondb');
const LokiJSAdapter = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript } = require('./load-typescript.cjs');
const { SessionManager } = loadTypescript('src/auth/SessionManager.ts');
const { countPendingChanges } = loadTypescript('src/database/pendingChanges.ts');
const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');

const account = (id) => ({
  userId: id,
  accessToken: 'token-' + id,
  email: id + '@test.local',
  firstName: id,
  lastName: 'Test',
  role: 'CAREGIVER',
});

function harness(options = {}) {
  const database = new Database({
    adapter: new LokiJSAdapter({
      schema,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
  const state = {
    token: null,
    user: null,
    writable: false,
    resets: 0,
    confirmations: 0,
    discard: false,
    autoAck: true,
  };
  const dependencies = {
    readSession: async () => ({ token: state.token, user: state.user }),
    saveSession: async (token, user) => {
      state.token = token;
      state.user = user;
    },
    clearSession: async () => {
      state.token = null;
      state.user = null;
    },
    getOwner: () => database.localStorage.get('owner'),
    setOwner: (id) => database.localStorage.set('owner', id),
    setLocked: (locked) => database.localStorage.set('locked', locked),
    isLocked: async () => (await database.localStorage.get('locked')) ?? false,
    countPending: () => countPendingChanges(database),
    pause: () => {},
    stopAndWait: async () => {},
    syncOnce: async () => false,
    resetDatabase: () =>
      database.write(async () => {
        state.resets++;
        await database.unsafeResetDatabase();
      }),
    allowWrites: (value) => {
      state.writable = value;
    },
    confirmDiscard: async () => {
      state.confirmations++;
      return state.discard;
    },
    ...options,
  };
  const session = new SessionManager(dependencies);
  session.subscribe(() => {
    if (state.autoAck && session.getSnapshot().phase !== 'authenticated')
      queueMicrotask(session.screensHidden);
  });
  const createPending = () =>
    database.write(() =>
      database.get('incidents').create((record) => {
        record.description = 'Incidencia offline';
      }),
    );
  return { session, state, database, dependencies, createPending };
}

test('cancelled offline logout preserves data and resumes the same account', async () => {
  const h = harness();
  await h.session.restore();
  await h.session.signIn(account('a'));
  await h.createPending();
  const resets = h.state.resets;
  await h.session.logout();
  assert.equal(h.state.confirmations, 1);
  assert.equal(h.state.resets, resets);
  assert.equal(await countPendingChanges(h.database), 1);
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
  assert.equal(h.state.token, 'token-a');
  assert.equal(h.state.writable, true);
});

test('explicitly discarded logout wipes database, ownership, cursor and credentials', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  await h.createPending();
  await h.database.adapter.setLocal('__watermelon_last_pulled_at', '1234');
  h.state.discard = true;
  await h.session.logout();
  assert.equal(await countPendingChanges(h.database), 0);
  assert.equal(await h.database.get('incidents').query().fetchCount(), 0);
  assert.equal((await h.database.adapter.getLocal('__watermelon_last_pulled_at')) ?? null, null);
  assert.equal((await h.database.localStorage.get('owner')) ?? null, null);
  assert.equal(h.state.token, null);
  assert.equal(h.session.getSnapshot().phase, 'signedOut');
  assert.equal(h.state.writable, false);
});

test('clean logout does not ask to discard and waits for screen teardown before resetting', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  const resets = h.state.resets;
  h.state.autoAck = false;
  const logout = h.session.logout();
  assert.equal(h.session.getSnapshot().phase, 'closing');
  assert.equal(h.state.writable, false);
  await new Promise(setImmediate);
  assert.equal(h.state.resets, resets);
  h.session.screensHidden();
  await logout;
  assert.equal(h.state.confirmations, 0);
  assert.equal(h.state.resets, resets + 1);
});

test('401 hides data, persists the lock and permits same-account reauthentication without loss', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  const record = await h.createPending();
  const resets = h.state.resets;
  await h.session.invalidate();
  assert.equal(h.session.getSnapshot().phase, 'reauthRequired');
  assert.equal(h.session.getSnapshot().user, null);
  assert.equal(h.state.token, null);
  assert.equal(h.state.writable, false);
  assert.equal(await h.database.localStorage.get('locked'), true);
  assert.equal(await countPendingChanges(h.database), 1);
  await h.session.signIn(account('a'));
  assert.equal(h.state.resets, resets);
  assert.equal(
    (await h.database.get('incidents').find(record.id)).description,
    'Incidencia offline',
  );
  assert.equal(h.state.token, 'token-a');
  assert.equal(await h.database.localStorage.get('locked'), false);
});

test('changing account cannot expose or send the previous account data without explicit discard', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  await h.createPending();
  await h.session.invalidate();
  await assert.rejects(h.session.signIn(account('b')), /conservado/);
  assert.equal(h.state.token, null);
  assert.equal(await countPendingChanges(h.database), 1);
  h.state.discard = true;
  await h.session.signIn(account('b'));
  assert.equal(await countPendingChanges(h.database), 0);
  assert.equal(await h.database.localStorage.get('owner'), 'b');
  assert.equal(h.state.token, 'token-b');
});

test('unowned legacy pending records are never silently assigned or uploaded', async () => {
  let syncCalls = 0;
  const h = harness({
    syncOnce: async () => {
      syncCalls++;
      return true;
    },
  });
  await h.createPending();
  await assert.rejects(h.session.signIn(account('a')), /conservado/);
  assert.equal(h.state.token, null);
  assert.equal((await h.database.localStorage.get('owner')) ?? null, null);
  assert.equal(syncCalls, 0);
  assert.equal(await countPendingChanges(h.database), 1);
});

test('an account marked for reauthentication stays locked after app restart', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  await h.createPending();
  await h.database.localStorage.set('locked', true);
  const restarted = new SessionManager(h.dependencies);
  h.state.writable = false;
  await restarted.restore();
  assert.equal(restarted.getSnapshot().phase, 'reauthRequired');
  assert.equal(restarted.getSnapshot().accessToken, null);
  assert.equal(h.state.writable, false);
  assert.equal(await countPendingChanges(h.database), 1);
});
