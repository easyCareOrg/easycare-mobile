const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Database } = require('@nozbe/watermelondb');
const { synchronize } = require('@nozbe/watermelondb/sync');
const LokiJSAdapter = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript } = require('./load-typescript.cjs');
const { SessionManager } = loadTypescript('src/auth/SessionManager.ts');
const { countPendingChanges, hasPendingChanges } = loadTypescript(
  'src/database/pendingChanges.ts',
);
const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');

const account = (id, overrides = {}) => ({
  userId: id,
  accessToken: 'token-' + id,
  refreshToken: 'refresh-' + id,
  tokenType: 'Bearer',
  email: id + '@test.local',
  firstName: id,
  lastName: 'Test',
  role: 'CAREGIVER',
  onboardingComplete: true,
  ...overrides,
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
    refreshToken: null,
    user: null,
    writable: false,
    online: true,
    resets: 0,
    syncCalls: 0,
    confirmations: 0,
    discard: false,
    autoAck: true,
    revokedTokens: [],
  };
  const dependencies = {
    readSession: async () => ({
      token: state.token,
      refreshToken: state.refreshToken,
      user: state.user,
    }),
    saveSession: async (token, user, refreshToken = null) => {
      state.token = token;
      state.refreshToken = refreshToken;
      state.user = user;
    },
    clearSession: async () => {
      state.token = null;
      state.refreshToken = null;
      state.user = null;
    },
    getOwner: () => database.localStorage.get('owner'),
    setOwner: (id) => database.localStorage.set('owner', id),
    setLocked: (locked) => database.localStorage.set('locked', locked),
    isLocked: async () => (await database.localStorage.get('locked')) ?? false,
    countPending: () => countPendingChanges(database),
    hasUnsyncedChanges: () => hasPendingChanges(database),
    checkOnline: async () => state.online,
    synchronize: async () => {
      state.syncCalls++;
      await synchronize({
        database,
        pullChanges: async () => ({ changes: {}, timestamp: 100 }),
        pushChanges: async () => {},
      });
    },
    pause: () => {},
    resume: () => {},
    waitForIdle: async () => {},
    stop: () => {},
    stopAndWait: async () => {},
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
    revokeSession: async (refreshToken) => {
      state.revokedTokens.push(refreshToken);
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

test('online logout with hasPending === true synchronizes first, revokes token and resets database', async () => {
  const h = harness();
  await h.session.restore();
  await h.session.signIn(account('a'));
  await h.createPending();
  assert.equal(await hasPendingChanges(h.database), true);
  const resetsBefore = h.state.resets;

  const outcome = await h.session.logout();

  assert.deepEqual(outcome, { status: 'completed' });
  assert.equal(h.state.syncCalls, 1);
  assert.deepEqual(h.state.revokedTokens, ['refresh-a']);
  assert.equal(h.state.resets, resetsBefore + 1);
  assert.equal(await hasPendingChanges(h.database), false);
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(h.session.getSnapshot().phase, 'signedOut');
});

test('online logout with hasPending === true aborts when push fails and preserves local data', async () => {
  const h = harness({
    synchronize: async () => {
      h.state.syncCalls++;
      throw new Error('Fallo al subir cambios (HTTP 500)');
    },
  });
  await h.session.restore();
  await h.session.signIn(account('a'));
  await h.createPending();
  const resetsBefore = h.state.resets;

  const outcome = await h.session.logout();

  assert.equal(outcome.status, 'aborted_sync_error');
  assert.match(outcome.message, /Fallo al subir cambios/);
  assert.equal(h.state.syncCalls, 1);
  assert.equal(h.state.resets, resetsBefore);
  assert.deepEqual(h.state.revokedTokens, []);
  assert.equal(await hasPendingChanges(h.database), true);
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
  assert.equal(h.state.token, 'token-a');
  assert.equal(h.state.refreshToken, 'refresh-a');
  assert.equal(h.state.writable, true);
});

test('offline logout with hasPending === false immediately resets database and clears local tokens without network calls', async () => {
  const h = harness();
  await h.session.restore();
  await h.session.signIn(account('a'));
  h.state.online = false;
  assert.equal(await hasPendingChanges(h.database), false);
  const resetsBefore = h.state.resets;

  const outcome = await h.session.logout();

  assert.deepEqual(outcome, { status: 'completed' });
  assert.equal(h.state.syncCalls, 0);
  assert.deepEqual(h.state.revokedTokens, []);
  assert.equal(h.state.resets, resetsBefore + 1);
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(h.session.getSnapshot().phase, 'signedOut');
  assert.equal(h.state.writable, false);
});

test('offline logout with hasPending === true blocks logout and preserves local data', async () => {
  const h = harness();
  await h.session.restore();
  await h.session.signIn(account('a'));
  await h.createPending();
  h.state.online = false;
  const resetsBefore = h.state.resets;

  const outcome = await h.session.logout();

  assert.deepEqual(outcome, { status: 'blocked_offline' });
  assert.equal(h.state.syncCalls, 0);
  assert.equal(h.state.resets, resetsBefore);
  assert.deepEqual(h.state.revokedTokens, []);
  assert.equal(await hasPendingChanges(h.database), true);
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
  assert.equal(h.state.token, 'token-a');
  assert.equal(h.state.refreshToken, 'refresh-a');
  assert.equal(h.state.writable, true);
});

test('emergency forceLogout wipes database, ownership, cursor and credentials even with pending offline changes', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  await h.createPending();
  await h.database.adapter.setLocal('__watermelon_last_pulled_at', '1234');
  h.state.online = false;

  const blocked = await h.session.logout();
  assert.deepEqual(blocked, { status: 'blocked_offline' });
  assert.equal(await hasPendingChanges(h.database), true);

  await h.session.forceLogout();

  assert.equal(await hasPendingChanges(h.database), false);
  assert.equal(await h.database.get('incidents').query().fetchCount(), 0);
  assert.equal((await h.database.adapter.getLocal('__watermelon_last_pulled_at')) ?? null, null);
  assert.equal((await h.database.localStorage.get('owner')) ?? null, null);
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(h.session.getSnapshot().phase, 'signedOut');
  assert.equal(h.state.writable, false);
});

test('best-effort POST /auth/logout failure does not block local resetDatabase and clearSession', async () => {
  const h = harness({
    revokeSession: async () => {
      throw new Error('Server 500 on logout');
    },
  });
  await h.session.signIn(account('a'));
  const resetsBefore = h.state.resets;

  const outcome = await h.session.logout();

  assert.deepEqual(outcome, { status: 'completed' });
  assert.equal(h.state.resets, resetsBefore + 1);
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(h.session.getSnapshot().phase, 'signedOut');
});

test('clean logout waits for screen teardown before resetting database', async () => {
  const h = harness();
  await h.session.signIn(account('a'));
  const resets = h.state.resets;
  h.state.autoAck = false;
  const logout = h.session.logout();
  await new Promise(setImmediate);
  assert.equal(h.session.getSnapshot().phase, 'closing');
  assert.equal(h.state.writable, false);
  assert.equal(h.state.resets, resets);
  h.session.screensHidden();
  const outcome = await logout;
  assert.deepEqual(outcome, { status: 'completed' });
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
  assert.equal(h.state.refreshToken, null);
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
  const h = harness();
  await h.createPending();
  await assert.rejects(h.session.signIn(account('a')), /conservado/);
  assert.equal(h.state.token, null);
  assert.equal((await h.database.localStorage.get('owner')) ?? null, null);
  assert.equal(h.state.syncCalls, 0);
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

test('refreshSession rotates access and refresh tokens and deduplicates concurrent callers', async () => {
  let calls = 0;
  const h = harness({
    refreshTokens: async (rt) => {
      calls += 1;
      assert.equal(rt, 'refresh-a');
      await new Promise(setImmediate);
      return account('a', { accessToken: 'token-a-rotated', refreshToken: 'refresh-a-rotated' });
    },
  });
  await h.session.signIn(account('a'));
  const [first, second] = await Promise.all([
    h.session.refreshSession(),
    h.session.refreshSession(),
  ]);
  assert.equal(calls, 1);
  assert.equal(first, 'token-a-rotated');
  assert.equal(second, 'token-a-rotated');
  assert.equal(h.state.token, 'token-a-rotated');
  assert.equal(h.state.refreshToken, 'refresh-a-rotated');
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
});

test('network failure during refresh keeps session authenticated and local writes enabled', async () => {
  const h = harness({
    refreshTokens: async () => {
      const err = new Error('Network unreachable');
      err.code = 'NETWORK_ERROR';
      throw err;
    },
  });
  await h.session.signIn(account('a'));
  await h.createPending();
  await assert.rejects(h.session.refreshSession(), /Network unreachable/);
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
  assert.equal(h.state.token, 'token-a');
  assert.equal(h.state.refreshToken, 'refresh-a');
  assert.equal(h.state.writable, true);
  assert.equal(await countPendingChanges(h.database), 1);
});

test('401 on refresh invalidates session and preserves pending local changes', async () => {
  const h = harness({
    refreshTokens: async () => {
      const err = new Error('Refresh token expired');
      err.status = 401;
      throw err;
    },
  });
  await h.session.signIn(account('a'));
  await h.createPending();
  const result = await h.session.refreshSession();
  assert.equal(result, null);
  assert.equal(h.session.getSnapshot().phase, 'reauthRequired');
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(h.state.writable, false);
  assert.equal(await countPendingChanges(h.database), 1);
});

test('refresh 401 during sync does not deadlock; same account keeps pending; other account blocked', async () => {
  let refreshPromise = null;
  let stopCalls = 0;
  let stopAndWaitCalls = 0;
  const h = harness({
    refreshTokens: async () => {
      const err = new Error('Refresh token revoked');
      err.status = 401;
      throw err;
    },
    stop: () => {
      stopCalls += 1;
    },
    // Models SyncManager.stop+waitForIdle while the in-flight sync awaits this refresh.
    stopAndWait: async () => {
      stopAndWaitCalls += 1;
      if (refreshPromise) await refreshPromise;
    },
    waitForIdle: async () => {
      if (refreshPromise) await refreshPromise;
    },
  });

  await h.session.signIn(account('ana'));
  await h.createPending();
  assert.equal(await countPendingChanges(h.database), 1);

  refreshPromise = h.session.refreshSession();
  const raced = await Promise.race([
    refreshPromise.then((token) => ({ status: 'done', token })),
    new Promise((resolve) =>
      setTimeout(() => resolve({ status: 'blocked_waiting_on_itself' }), 200),
    ),
  ]);
  assert.equal(raced.status, 'done');
  assert.equal(raced.token, null);
  assert.equal(h.session.getSnapshot().phase, 'reauthRequired');
  assert.equal(h.state.writable, false);
  assert.equal(h.state.token, null);
  assert.equal(h.state.refreshToken, null);
  assert.equal(await h.database.localStorage.get('locked'), true);
  assert.equal(await countPendingChanges(h.database), 1);
  assert.ok(stopCalls >= 1);
  // Invalidate must not have awaited the sync-held stopAndWait (that is the deadlock).
  assert.equal(stopAndWaitCalls, 1); // only the initial signIn

  await assert.rejects(h.session.signIn(account('other')), /conservado/);
  assert.equal(await countPendingChanges(h.database), 1);
  assert.equal(h.state.token, null);

  await h.session.signIn(account('ana'));
  assert.equal(h.session.getSnapshot().phase, 'authenticated');
  assert.equal(h.state.writable, true);
  assert.equal(await countPendingChanges(h.database), 1);
  assert.equal(await h.database.localStorage.get('locked'), false);
});

test('updateAuthenticatedUser flips onboardingComplete and role without resetting the database', async () => {
  const h = harness();
  await h.session.restore();
  await h.session.signIn(
    account('onboard', {
      role: null,
      onboardingComplete: false,
    }),
  );
  await h.createPending();
  const resetsBefore = h.state.resets;
  const pendingBefore = await countPendingChanges(h.database);

  await h.session.updateAuthenticatedUser(
    {
      userId: 'onboard',
      email: 'onboard@test.local',
      firstName: 'onboard',
      lastName: 'Test',
      role: 'FAMILY_COORDINATOR',
      onboardingComplete: true,
    },
    {
      accessToken: 'token-onboard-new',
      refreshToken: 'refresh-onboard-new',
    },
  );

  const snap = h.session.getSnapshot();
  assert.equal(snap.phase, 'authenticated');
  assert.equal(snap.user.role, 'FAMILY_COORDINATOR');
  assert.equal(snap.user.onboardingComplete, true);
  assert.equal(snap.accessToken, 'token-onboard-new');
  assert.equal(snap.refreshToken, 'refresh-onboard-new');
  assert.equal(h.state.user.onboardingComplete, true);
  assert.equal(h.state.resets, resetsBefore);
  assert.equal(await countPendingChanges(h.database), pendingBefore);
  assert.equal(await h.database.localStorage.get('owner'), 'onboard');
});

test('performRefresh applies rotated role and onboardingComplete to the session user', async () => {
  const h = harness({
    refreshTokens: async () =>
      account('onboard', {
        accessToken: 'token-rotated',
        refreshToken: 'refresh-rotated',
        role: 'CAREGIVER',
        onboardingComplete: true,
      }),
  });
  await h.session.signIn(
    account('onboard', {
      role: null,
      onboardingComplete: false,
    }),
  );

  const token = await h.session.refreshSession();
  assert.equal(token, 'token-rotated');
  assert.equal(h.session.getSnapshot().user.role, 'CAREGIVER');
  assert.equal(h.session.getSnapshot().user.onboardingComplete, true);
  assert.equal(h.state.user.onboardingComplete, true);
  assert.equal(h.state.refreshToken, 'refresh-rotated');
});
