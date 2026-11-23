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
  assert.deepEqual(CareMembership.parseRoles('["ELDERLY"]'), ['ELDERLY']);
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
    email: 'coord@easycare.test',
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
      m._raw.created_at = 1000;
      m.elderlyId = legacyElderlyId;
      m.userId = coordinatorUser.userId;
      m.roles = '["FAMILY_COORDINATOR"]';
      m.status = 'ACTIVE';
    });
    await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m._raw.created_at = 2000;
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

test('CareMembership.serializeRoles and formatRolesLabel produce canonical sorted output', () => {
  const { CareMembership } = models;
  assert.equal(
    CareMembership.serializeRoles(['FAMILY_COORDINATOR', 'CAREGIVER', 'FAMILY_COORDINATOR']),
    '["CAREGIVER","FAMILY_COORDINATOR"]',
  );
  assert.equal(CareMembership.serializeRoles(['CAREGIVER']), '["CAREGIVER"]');
  assert.equal(
    CareMembership.formatRolesLabel(['FAMILY_COORDINATOR', 'CAREGIVER']),
    'Coordinador y Cuidador',
  );
  assert.equal(CareMembership.formatRolesLabel(['FAMILY_COORDINATOR']), 'Coordinador familiar');
  assert.equal(CareMembership.formatRolesLabel(['CAREGIVER']), 'Cuidador/a');
  assert.equal(CareMembership.formatRolesLabel(['ELDERLY']), 'Adulto mayor');
  assert.equal(CareMembership.formatRolesLabel([]), 'Sin rol activo');
});

test('ELDERLY accounts never fall back to legacy coordinator/caregiver tables', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({ './index': { database }, '../index': { database } });
  const { fetchElderlyIds, fetchElderlyMemberships } = load('src/database/scope.ts');

  const elderlyUser = {
    userId: randomUUID(),
    email: 'mayor@easycare.test',
    firstName: 'María',
    lastName: 'Mayor',
    role: 'ELDERLY',
    onboardingComplete: true,
  };
  const legacyElderlyId = randomUUID();

  await database.write(async () => {
    await database.get('elderlies').create((e) => {
      e._raw.id = legacyElderlyId;
      e.familyCoordinatorId = elderlyUser.userId;
      e.firstName = 'Ana';
      e.lastName = 'García';
    });
    await database.get('caregiver_assignments').create((a) => {
      a._raw.id = randomUUID();
      a.elderlyId = legacyElderlyId;
      a.caregiverId = elderlyUser.userId;
      a.status = 'ACTIVE';
    });
  });

  assert.deepEqual(await fetchElderlyIds(elderlyUser), []);
  assert.deepEqual(await fetchElderlyMemberships(elderlyUser), []);

  const membershipElderlyId = randomUUID();
  await database.write(async () => {
    await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m._raw.created_at = 1000;
      m.elderlyId = membershipElderlyId;
      m.userId = elderlyUser.userId;
      m.roles = '["ELDERLY"]';
      m.status = 'ACTIVE';
    });
  });

  assert.deepEqual(await fetchElderlyIds(elderlyUser), [membershipElderlyId]);
  assert.deepEqual(await fetchElderlyMemberships(elderlyUser), [
    { elderlyId: membershipElderlyId, roles: ['ELDERLY'] },
  ]);
});

test('ELDERLY membership observe omits sortBy so Watermelon canEncode simple observation; operational roles keep order', () => {
  const canEncodeMatcher =
    require('@nozbe/watermelondb/observation/encodeMatcher/canEncode').default;
  const database = createDatabase();
  const load = createTypescriptLoader({ './index': { database }, '../index': { database } });
  const { observeElderlyMemberships } = load('src/database/scope.ts');

  const collection = database.get('care_memberships');
  const originalQuery = collection.query.bind(collection);
  let capturedDescription = null;
  collection.query = (...clauses) => {
    const query = originalQuery(...clauses);
    capturedDescription = query.description;
    return query;
  };

  const elderlyUser = {
    userId: randomUUID(),
    email: 'mayor@easycare.test',
    firstName: 'María',
    lastName: 'Mayor',
    role: 'ELDERLY',
    onboardingComplete: true,
  };
  const stopElderly = observeElderlyMemberships(elderlyUser, () => {});
  assert.ok(capturedDescription);
  assert.equal(capturedDescription.sortBy.length, 0);
  assert.equal(canEncodeMatcher(capturedDescription), true);
  stopElderly();

  capturedDescription = null;
  const coordinatorUser = {
    userId: randomUUID(),
    email: 'coord@easycare.test',
    firstName: 'Coord',
    lastName: 'Test',
    role: 'FAMILY_COORDINATOR',
    onboardingComplete: true,
  };
  const stopCoordinator = observeElderlyMemberships(coordinatorUser, () => {});
  assert.ok(capturedDescription);
  assert.ok(capturedDescription.sortBy.length > 0);
  assert.equal(canEncodeMatcher(capturedDescription), false);
  stopCoordinator();
});

test('careMemberships repository updates dual roles, suspends/reactivates, revokes caregivers, and prevents orphaning last coordinator', async () => {
  const database = createDatabase();
  const load = createTypescriptLoader({ './index': { database }, '../index': { database } });
  const { setLocalWritesEnabled } = load('src/database/localWrites.ts');
  const {
    updateCareMembershipRoles,
    suspendCareMembership,
    reactivateCareMembership,
    revokeCareMembership,
  } = load('src/database/repositories/careMemberships.ts');

  setLocalWritesEnabled(true);

  const elderlyId = randomUUID();
  const coordUserId = randomUUID();
  const caregiverUserId = randomUUID();
  let coordMembership;
  let caregiverMembership;

  await database.write(async () => {
    coordMembership = await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m.elderlyId = elderlyId;
      m.userId = coordUserId;
      m.roles = '["FAMILY_COORDINATOR"]';
      m.status = 'ACTIVE';
    });
    caregiverMembership = await database.get('care_memberships').create((m) => {
      m._raw.id = randomUUID();
      m.elderlyId = elderlyId;
      m.userId = caregiverUserId;
      m.roles = '["CAREGIVER"]';
      m.status = 'ACTIVE';
    });
  });

  // 1. Sole coordinator cannot remove their own FAMILY_COORDINATOR role, suspend, or revoke themselves
  await assert.rejects(
    () => updateCareMembershipRoles(coordMembership, ['CAREGIVER']),
    /coordinador familiar activo/i,
  );
  await assert.rejects(
    () => suspendCareMembership(coordMembership),
    /coordinador familiar activo/i,
  );
  await assert.rejects(() => revokeCareMembership(coordMembership), /coordinador familiar activo/i);

  // 2. Coordinator CAN enable dual role (Coordinator + Caregiver) on themselves
  await updateCareMembershipRoles(coordMembership, ['FAMILY_COORDINATOR', 'CAREGIVER']);
  assert.equal(coordMembership.roles, '["CAREGIVER","FAMILY_COORDINATOR"]');
  assert.deepEqual(coordMembership.parsedRoles, ['CAREGIVER', 'FAMILY_COORDINATOR']);

  // 3. Coordinator can suspend caregiver (INACTIVE) preserving roles and reactivate them
  await suspendCareMembership(caregiverMembership);
  assert.equal(caregiverMembership.status, 'INACTIVE');
  assert.deepEqual(caregiverMembership.parsedRoles, ['CAREGIVER']);
  await reactivateCareMembership(caregiverMembership);
  assert.equal(caregiverMembership.status, 'ACTIVE');

  // 4. Once caregiver is promoted to co-coordinator, original coordinator CAN drop coordinator role
  await updateCareMembershipRoles(caregiverMembership, ['CAREGIVER', 'FAMILY_COORDINATOR']);
  await updateCareMembershipRoles(coordMembership, ['CAREGIVER']);
  assert.equal(coordMembership.roles, '["CAREGIVER"]');

  // 5. Definitively unlinked (REVOKED) member cannot be reactivated via reactivateCareMembership
  await revokeCareMembership(coordMembership);
  assert.equal(coordMembership.status, 'REVOKED');
  await assert.rejects(
    () => reactivateCareMembership(coordMembership),
    /desvinculada definitivamente/i,
  );
});

test('invitationQr formats QR payloads and extracts valid 6-char codes from QR and manual inputs', () => {
  const { buildInvitationQrPayload, parseInvitationCodeFromInput, sanitizeManualInviteCode } =
    loadTypescript('src/domain/invitationQr.ts');

  assert.equal(sanitizeManualInviteCode(' ab-23c d99 '), 'AB23CD');
  assert.equal(buildInvitationQrPayload('ab23cd'), 'EASYCARE:AB23CD');

  assert.equal(parseInvitationCodeFromInput('EASYCARE:ab23cd'), 'AB23CD');
  assert.equal(parseInvitationCodeFromInput('  easycare : X9Y8Z7 '), 'X9Y8Z7');
  assert.equal(parseInvitationCodeFromInput('easycare://invite?code=m4n5p6'), 'M4N5P6');
  assert.equal(
    parseInvitationCodeFromInput('https://easycare.app/join?code=Q7R8S9&ref=qr'),
    'Q7R8S9',
  );
  assert.equal(parseInvitationCodeFromInput('ab23cd'), 'AB23CD');

  assert.equal(parseInvitationCodeFromInput(''), null);
  assert.equal(parseInvitationCodeFromInput('ABC'), null);
  assert.equal(parseInvitationCodeFromInput('https://example.com/not-a-code'), null);
  assert.equal(parseInvitationCodeFromInput('EASYCARE:TOOLONG123'), null);
});
