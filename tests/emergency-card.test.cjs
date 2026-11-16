const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { buildEmergencyCard, formatLastSynced, toTelUri, NOT_PROVIDED } = loadTypescript(
  'src/domain/emergencyCard.ts',
);

const NOW = new Date(2026, 10, 12, 18, 30); // 12/11/2026 18:30 local time
const SYNCED_AT = new Date(2026, 10, 12, 17, 44).getTime();
const VIEWER = 'viewer';

function elderly(patch = {}) {
  return {
    id: 'antonio',
    firstName: 'Antonio',
    lastName: 'Fernández Rodríguez',
    birthDate: '1941-03-02',
    bloodType: 'A+',
    allergies: 'Penicilina, Ibuprofeno',
    sipNumber: '4521873',
    pathologies: 'Hipertensión arterial, Diabetes tipo 2, Reflujo gastroesofágico',
    doctorName: 'Dra. Lucía Navarro Pérez',
    doctorPhone: '96 555 01 23',
    ...patch,
  };
}

function membership(userId, roles, status = 'ACTIVE', elderlyId = 'antonio') {
  return { elderlyId, userId, roles: JSON.stringify(roles), status };
}

const user = (id, firstName, lastName, phone) => ({ id, firstName, lastName, phone });

const noContacts = { memberships: [], users: [], viewerUserId: VIEWER };

function build(patch = {}) {
  return buildEmergencyCard({
    elderly: elderly(),
    familyContacts: noContacts,
    lastSyncedAt: SYNCED_AT,
    connection: 'online',
    now: NOW,
    ...patch,
  });
}

/** Every value shown on the card, to check that nothing else leaks into it. */
function allTexts(card) {
  return JSON.stringify(card);
}

test('(a) never downloaded and offline: not_downloaded, offline, no fields and no placeholders', () => {
  for (const connection of ['offline', 'unavailable']) {
    const card = build({ lastSyncedAt: null, elderly: null, connection });
    assert.deepEqual(card, { kind: 'not_downloaded', offline: true });
    assert.ok(!allTexts(card).includes(NOT_PROVIDED));
  }
  const rowMissingAfterSync = build({ elderly: null, connection: 'offline' });
  assert.equal(rowMissingAfterSync.kind, 'not_downloaded');
  const online = build({ lastSyncedAt: null, elderly: null, connection: 'online' });
  assert.deepEqual(online, { kind: 'not_downloaded', offline: false });
});

test('data on the device without a stored sync time is shown with the time marked unavailable', () => {
  for (const connection of ['offline', 'online']) {
    const card = build({ lastSyncedAt: null, connection });
    assert.equal(card.kind, 'ready');
    assert.equal(card.offline, connection === 'offline');
    assert.equal(card.lastSyncedAt, null);
    assert.equal(card.lastSyncedLabel, null);
    assert.equal(card.fullName, 'Antonio Fernández Rodríguez');
  }
});

test('(b) no pathologies, doctor or SIP: each shows "No indicado" and no block is empty', () => {
  const card = build({
    elderly: elderly({
      pathologies: null,
      doctorName: null,
      doctorPhone: '  ',
      sipNumber: '',
      allergies: null,
      bloodType: null,
      birthDate: null,
    }),
  });
  assert.equal(card.kind, 'ready');
  assert.deepEqual(card.sipNumber, { text: NOT_PROVIDED, provided: false });
  assert.deepEqual(card.pathologies, [{ text: NOT_PROVIDED, provided: false }]);
  assert.deepEqual(card.allergies, [{ text: NOT_PROVIDED, provided: false }]);
  assert.deepEqual(card.doctor.name, { text: NOT_PROVIDED, provided: false });
  assert.equal(card.doctor.phone.provided, false);
  assert.equal(card.doctor.phone.telUri, null, 'no phone means no call action');
  assert.deepEqual(card.bloodType, { text: NOT_PROVIDED, provided: false });
  assert.deepEqual(card.age, { text: NOT_PROVIDED, provided: false });
  assert.equal(card.familyContacts.length, 1);
  assert.equal(card.familyContacts[0].name.text, NOT_PROVIDED);
  assert.equal(card.familyContacts[0].phone.telUri, null);
  for (const block of [card.allergies, card.pathologies, card.familyContacts]) {
    assert.ok(block.length > 0);
  }
});

test('(c) downloaded data: online shows the sync time; offline shows the same data and the same time', () => {
  const online = build({ connection: 'online' });
  assert.equal(online.kind, 'ready');
  assert.equal(online.offline, false);
  assert.equal(online.lastSyncedAt, SYNCED_AT);
  assert.equal(online.lastSyncedLabel, 'hoy a las 17:44');
  assert.equal(build({ connection: 'checking' }).offline, false);

  for (const connection of ['offline', 'unavailable']) {
    const offline = build({ connection });
    assert.equal(offline.offline, true);
    assert.equal(offline.lastSyncedAt, SYNCED_AT);
    assert.equal(offline.lastSyncedLabel, 'hoy a las 17:44');
    assert.deepEqual({ ...offline, offline: false }, online);
  }
});

test('(d) complete data: every block, only active coordinators except the viewer, tel normalized, no medication', () => {
  const familyContacts = {
    viewerUserId: VIEWER,
    memberships: [
      membership('marta', ['FAMILY_COORDINATOR']),
      membership('javier', ['CAREGIVER', 'FAMILY_COORDINATOR']),
      membership(VIEWER, ['FAMILY_COORDINATOR']),
      membership('rosa', ['CAREGIVER']),
      membership('suspended', ['FAMILY_COORDINATOR'], 'INACTIVE'),
      membership('revoked', ['FAMILY_COORDINATOR'], 'REVOKED'),
      membership('other-elderly', ['FAMILY_COORDINATOR'], 'ACTIVE', 'someone-else'),
      { elderlyId: 'antonio', userId: 'legacy', roles: 'FAMILY_COORDINATOR', status: 'ACTIVE' },
    ],
    users: [
      user('marta', 'Marta', 'Fernández Gil', '612 345 678'),
      user('javier', 'Javier', 'Fernández Gil', '+34 698-765-432'),
      user(VIEWER, 'Rosa', 'Muñoz', '600000000'),
      user('rosa', 'Rosa', 'Cuidadora', '611111111'),
      user('suspended', 'Susana', 'Suspendida', '622222222'),
      user('revoked', 'Ramón', 'Revocado', '633333333'),
      user('other-elderly', 'Otro', 'Mayor', '644444444'),
      user('legacy', 'Lola', 'Legado', 'llamar por la tarde'),
    ],
  };
  const card = build({ familyContacts });
  assert.equal(card.kind, 'ready');
  assert.equal(card.fullName, 'Antonio Fernández Rodríguez');
  assert.equal(card.initials, 'AF');
  assert.deepEqual(card.age, { text: '85 años', provided: true });
  assert.deepEqual(card.bloodType, { text: 'A+', provided: true });
  assert.deepEqual(card.sipNumber, { text: '4521873', provided: true });
  assert.deepEqual(
    card.allergies.map((item) => item.text),
    ['Penicilina', 'Ibuprofeno'],
  );
  assert.deepEqual(
    card.pathologies.map((item) => item.text),
    ['Hipertensión arterial', 'Diabetes tipo 2', 'Reflujo gastroesofágico'],
  );
  assert.equal(card.doctor.name.text, 'Dra. Lucía Navarro Pérez');
  assert.equal(card.doctor.phone.text, '96 555 01 23');
  assert.equal(card.doctor.phone.telUri, 'tel:965550123');

  assert.deepEqual(
    card.familyContacts.map((contact) => [contact.name.text, contact.phone.text, contact.phone.telUri]),
    [
      ['Javier Fernández Gil', '+34 698-765-432', 'tel:+34698765432'],
      ['Lola Legado', 'llamar por la tarde', null],
      ['Marta Fernández Gil', '612 345 678', 'tel:612345678'],
    ],
  );

  const serialized = allTexts(card).toLowerCase();
  for (const forbidden of ['medic', 'prescription', 'dose', 'bitácora', 'logbook', 'log_entries']) {
    assert.ok(!serialized.includes(forbidden), `card must not include ${forbidden}`);
  }
  assert.deepEqual(Object.keys(card).sort(), [
    'age',
    'allergies',
    'bloodType',
    'doctor',
    'familyContacts',
    'fullName',
    'initials',
    'kind',
    'lastSyncedAt',
    'lastSyncedLabel',
    'offline',
    'pathologies',
    'sipNumber',
  ]);
});

test('sync time is formatted as today, yesterday or a full Spanish date in 24 h', () => {
  assert.equal(formatLastSynced(new Date(2026, 10, 12, 0, 5).getTime(), NOW), 'hoy a las 00:05');
  assert.equal(formatLastSynced(new Date(2026, 10, 11, 23, 59).getTime(), NOW), 'ayer a las 23:59');
  assert.equal(
    formatLastSynced(new Date(2026, 10, 3, 9, 7).getTime(), NOW),
    '03/11/2026 a las 09:07',
  );
  const newYear = new Date(2027, 0, 1, 8, 0);
  assert.equal(formatLastSynced(new Date(2026, 11, 31, 21, 30).getTime(), newYear), 'ayer a las 21:30');
});

test('phone numbers become tel: URIs keeping the leading plus, or no call action', () => {
  assert.equal(toTelUri('612 345 678'), 'tel:612345678');
  assert.equal(toTelUri(' +34 612-345-678 '), 'tel:+34612345678');
  assert.equal(toTelUri('(96) 555.01.23'), 'tel:965550123');
  assert.equal(toTelUri(''), null);
  assert.equal(toTelUri(null), null);
  assert.equal(toTelUri('+'), null);
  assert.equal(toTelUri('12'), null);
  assert.equal(toTelUri('612 34 ext 5'), null);
  assert.equal(toTelUri('6+12345678'), null);
});

test('age respects birthdays that have not happened yet this year', () => {
  assert.equal(build({ elderly: elderly({ birthDate: '1941-11-13' }) }).age.text, '84 años');
  assert.equal(build({ elderly: elderly({ birthDate: '1941-11-12' }) }).age.text, '85 años');
  assert.equal(build({ elderly: elderly({ birthDate: '2030-01-01' }) }).age.provided, false);
});
