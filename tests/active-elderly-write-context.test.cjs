const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const ts = require('typescript');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');
const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');
const { CareMembership } = models;

const root = path.resolve(__dirname, '..');
const providerSourcePath = path.join(root, 'src/context/ActiveElderlyContext.tsx');

function createDatabase() {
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

/**
 * Executes the real ActiveElderlyProvider TSX with a minimal hooks harness.
 * Layout-effect deps come from production code (not from the test).
 */
function mountActiveElderlyProvider({ localWrites, getAuth, getMemberships }) {
  let previousDeps;
  let cleanup;
  let stateIndex = 0;

  const react = {
    createContext: () => ({ Provider: () => null }),
    createElement: () => null,
    useContext: () => null,
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useEffect: () => {},
    useState: (initial) => {
      const call = stateIndex++;
      if (call === 0) {
        const auth = getAuth();
        return [
          {
            userId: auth.user?.userId,
            memberships: getMemberships(),
          },
          () => {},
        ];
      }
      return [initial, () => {}];
    },
    useLayoutEffect: (setup, deps) => {
      if (
        previousDeps &&
        deps.length === previousDeps.length &&
        deps.every((dep, index) => Object.is(dep, previousDeps[index]))
      ) {
        return;
      }
      if (typeof cleanup === 'function') {
        cleanup();
      }
      previousDeps = deps;
      cleanup = setup();
    },
  };
  react.default = react;

  const { outputText } = ts.transpileModule(fs.readFileSync(providerSourcePath, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
    },
    fileName: providerSourcePath,
  });

  const compiled = { exports: {} };
  const roles = loadTypescript('src/domain/roles.ts');
  const localRequire = (id) => {
    if (id === 'react') return react;
    if (id === '@/auth/AuthContext') return { useAuth: () => getAuth() };
    if (id === '@/database/localWrites') return localWrites;
    if (id === '@/database/scope') return { observeElderlyMemberships: () => () => {} };
    if (id === '@/domain/roles') return roles;
    throw new Error(`Unexpected import: ${id}`);
  };
  new Function('require', 'module', 'exports', outputText)(
    localRequire,
    compiled,
    compiled.exports,
  );

  return {
    render() {
      stateIndex = 0;
      compiled.exports.ActiveElderlyProvider({ children: null });
    },
    unmount() {
      if (typeof cleanup === 'function') {
        cleanup();
      }
      cleanup = undefined;
      previousDeps = undefined;
    },
  };
}

test('ActiveElderlyProvider keeps write token across same-user refresh and persists via repository', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({
    './index': { database },
    '../index': { database },
  });
  const localWrites = load('src/database/localWrites.ts');
  const { createCareShift } = load('src/database/repositories/careShifts.ts');

  const userId = randomUUID();
  const caregiverId = randomUUID();
  const elderlyId = randomUUID();
  let auth = {
    user: {
      userId,
      email: 'coord@easycare.test',
      firstName: 'Carlos',
      lastName: 'Coord',
      role: 'FAMILY_COORDINATOR',
      onboardingComplete: true,
    },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  const memberships = [{ elderlyId, roles: ['FAMILY_COORDINATOR'] }];

  localWrites.setLocalWritesEnabled(true);
  await database.write(async () => {
    await database.get('care_memberships').create((row) => {
      row._raw.id = randomUUID();
      row.elderlyId = elderlyId;
      row.userId = userId;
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
  });

  const provider = mountActiveElderlyProvider({
    localWrites,
    getAuth: () => auth,
    getMemberships: () => memberships,
  });

  provider.render();
  const formToken = localWrites.captureLocalWriteToken(userId, elderlyId);
  const generationOpen = localWrites.getLocalWriteContextGeneration();
  assert.doesNotThrow(() => localWrites.assertLocalWriteToken(formToken));

  // Token refresh: new AuthUser object, same userId / person.
  auth = {
    ...auth,
    user: { ...auth.user },
  };
  provider.render();
  assert.equal(localWrites.getLocalWriteContextGeneration(), generationOpen);
  assert.doesNotThrow(() => localWrites.assertLocalWriteToken(formToken));

  // Profile update on the same account must also leave the open-form token valid.
  auth = {
    ...auth,
    user: { ...auth.user, firstName: 'Carlitos', role: 'FAMILY_COORDINATOR' },
  };
  provider.render();
  assert.equal(localWrites.getLocalWriteContextGeneration(), generationOpen);

  const created = await createCareShift(
    auth.user,
    elderlyId,
    {
      caregiverId,
      assignmentType: 'ONCE',
      startDate: '2026-11-17',
      endDate: null,
      weekDays: null,
      startTime: '08:00',
      endTime: '16:00',
      notes: null,
    },
    formToken,
  );
  assert.equal(created.elderlyId, elderlyId);
  assert.equal(await database.get('care_shifts').query().fetchCount(), 1);

  provider.unmount();
});

test('ActiveElderlyProvider invalidates tokens on real person/account/session/unmount changes', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({
    './index': { database },
    '../index': { database },
  });
  const localWrites = load('src/database/localWrites.ts');

  const userIdA = randomUUID();
  const userIdB = randomUUID();
  const elderlyA = randomUUID();
  const elderlyB = randomUUID();
  let auth = {
    user: { userId: userIdA, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  let memberships = [{ elderlyId: elderlyA, roles: ['FAMILY_COORDINATOR'] }];

  localWrites.setLocalWritesEnabled(true);
  const provider = mountActiveElderlyProvider({
    localWrites,
    getAuth: () => auth,
    getMemberships: () => memberships,
  });

  provider.render();
  const tokenA = localWrites.captureLocalWriteToken(userIdA, elderlyA);

  // A → B → A: original token stays rejected after returning to A.
  memberships = [{ elderlyId: elderlyB, roles: ['FAMILY_COORDINATOR'] }];
  provider.render();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenA), /contexto de cuidado/);
  memberships = [{ elderlyId: elderlyA, roles: ['FAMILY_COORDINATOR'] }];
  provider.render();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenA), /contexto de cuidado/);

  provider.render();
  const tokenBeforeAccount = localWrites.captureLocalWriteToken(userIdA, elderlyA);
  auth = {
    user: { userId: userIdB, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  memberships = [{ elderlyId: elderlyA, roles: ['FAMILY_COORDINATOR'] }];
  provider.render();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenBeforeAccount), /contexto de cuidado/);

  auth = {
    user: { userId: userIdB, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  provider.render();
  const tokenBeforeLogout = localWrites.captureLocalWriteToken(userIdB, elderlyA);
  auth = { ...auth, isLoggingOut: true };
  provider.render();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenBeforeLogout), /contexto de cuidado/);

  auth = {
    user: { userId: userIdA, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  memberships = [{ elderlyId: elderlyA, roles: ['FAMILY_COORDINATOR'] }];
  provider.render();
  const tokenBeforePhase = localWrites.captureLocalWriteToken(userIdA, elderlyA);
  auth = { ...auth, phase: 'reauthRequired' };
  provider.render();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenBeforePhase), /contexto de cuidado/);

  auth = {
    user: { userId: userIdA, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  provider.render();
  const tokenBeforeUnmount = localWrites.captureLocalWriteToken(userIdA, elderlyA);
  provider.unmount();
  assert.throws(() => localWrites.assertLocalWriteToken(tokenBeforeUnmount), /contexto de cuidado/);
});

test('queued repository write rejects when ActiveElderlyProvider changes person mid-flight', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({
    './index': { database },
    '../index': { database },
  });
  const localWrites = load('src/database/localWrites.ts');

  const userId = randomUUID();
  const elderlyA = randomUUID();
  const elderlyB = randomUUID();
  let auth = {
    user: { userId, role: 'FAMILY_COORDINATOR' },
    phase: 'authenticated',
    isLoggingOut: false,
  };
  let memberships = [{ elderlyId: elderlyA, roles: ['FAMILY_COORDINATOR'] }];

  localWrites.setLocalWritesEnabled(true);
  const provider = mountActiveElderlyProvider({
    localWrites,
    getAuth: () => auth,
    getMemberships: () => memberships,
  });
  provider.render();
  const token = localWrites.captureLocalWriteToken(userId, elderlyA);

  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const blocker = database.write(async () => gate);
  const stale = assert.rejects(
    localWrites.writeLocalWithToken(token, async () => {
      await database.get('incidents').create((row) => {
        row.description = 'Tras cambio de persona en provider';
      });
    }),
    /contexto de cuidado/,
  );

  memberships = [{ elderlyId: elderlyB, roles: ['FAMILY_COORDINATOR'] }];
  provider.render();
  release();
  await blocker;
  await stale;
  assert.equal(await database.get('incidents').query().fetchCount(), 0);
  provider.unmount();
});
