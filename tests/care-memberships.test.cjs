const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');
const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');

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

test('CareMembership.parseRoles parses JSON arrays, CSV fallbacks, and filters unknown roles', () => {
  const { CareMembership } = models;
  assert.deepEqual(CareMembership.parseRoles('["FAMILY_COORDINATOR","CAREGIVER"]'), [
    'FAMILY_COORDINATOR',
    'CAREGIVER',
  ]);
  assert.deepEqual(CareMembership.parseRoles('CAREGIVER, FAMILY_COORDINATOR'), [
    'CAREGIVER',
    'FAMILY_COORDINATOR',
  ]);
  assert.deepEqual(CareMembership.parseRoles('["UNKNOWN","CAREGIVER"]'), ['CAREGIVER']);
  assert.deepEqual(CareMembership.parseRoles(null), []);
  assert.deepEqual(CareMembership.parseRoles(''), []);
});

test('scope falls back to legacy tables when care_memberships is empty and switches to care_memberships once populated', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({ './index': { database }, '../index': { database } });
  const { fetchElderlyIds, fetchElderlyMemberships, observeElderlyIds } =
    load('src/database/scope.ts');

  const coordinatorUser = {
    userId: randomUUID(),
    email: 'coord@kedeia.test',
    firstName: 'Coord',
    lastName: 'Test',
    role: 'FAMILY_COORDINATOR',
    onboardingComplete: true,
  };
  const legacyElderlyId = randomUUID();
  const secondElderlyId = randomUUID();

  await database.write(async () => {
    await database.get('elderlies').create((e) => {
      e._raw.id = legacyElderlyId;
      e.familyCoordinatorId = coordinatorUser.userId;
      e.firstName = 'Ana';
      e.lastName = 'García';
    });
    await database.get('elderlies').create((e) => {
      e._raw.id = secondElderlyId;
      e.familyCoordinatorId = randomUUID();
      e.firstName = 'Luis';
      e.lastName = 'Pérez';
    });
  });

  // 1. Pre-pull fallback reads from elderlies.family_coordinator_id
  assert.deepEqual(await fetchElderlyIds(coordinatorUser), [legacyElderlyId]);

  const emissions = [];
  const unsubscribe = observeElderlyIds(coordinatorUser, (ids) => emissions.push(ids));
  await new Promise(setImmediate);
  assert.deepEqual(emissions.at(-1), [legacyElderlyId]);

  // 2. Populate care_memberships for both elderlies (multi-patient + additive roles)
  await database.write(async () => {
    await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m.elderlyId = legacyElderlyId;
      m.userId = coordinatorUser.userId;
      m.roles = '["FAMILY_COORDINATOR"]';
      m.status = 'ACTIVE';
    });
    await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m.elderlyId = secondElderlyId;
      m.userId = coordinatorUser.userId;
      m.roles = '["CAREGIVER","FAMILY_COORDINATOR"]';
      m.status = 'ACTIVE';
    });
  });

  await new Promise(setImmediate);
  assert.deepEqual(await fetchElderlyIds(coordinatorUser), [legacyElderlyId, secondElderlyId]);
  const memberships = await fetchElderlyMemberships(coordinatorUser);
  assert.equal(memberships.length, 2);
  assert.deepEqual(memberships[1].roles, ['CAREGIVER', 'FAMILY_COORDINATOR']);
  assert.deepEqual(emissions.at(-1), [legacyElderlyId, secondElderlyId]);

  // 3. Revoking a membership removes it even if legacy family_coordinator_id still points to the user
  const allMemberships = await database.get('care_memberships').query().fetch();
  const firstMembership = allMemberships.find((m) => m.elderlyId === legacyElderlyId);
  await database.write(async () => {
    await firstMembership.update((m) => {
      m.status = 'REVOKED';
    });
  });

  await new Promise(setImmediate);
  assert.deepEqual(await fetchElderlyIds(coordinatorUser), [secondElderlyId]);
  assert.deepEqual(emissions.at(-1), [secondElderlyId]);
  unsubscribe();
});

