const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { buildEmergencyCard, formatFrequency, formatLastSynced, toTelUri, NOT_PROVIDED } =
  loadTypescript('src/domain/emergencyCard.ts');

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
    medication: { prescriptions: [], medications: [] },
    logbook: { vitalSigns: [], incidents: [], users: [] },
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

test('(d) complete data: every block, only active coordinators except the viewer, tel normalized', () => {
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
    card.familyContacts.map((contact) => [
      contact.name.text,
      contact.phone.text,
      contact.phone.telUri,
    ]),
    [
      ['Javier Fernández Gil', '+34 698-765-432', 'tel:+34698765432'],
      ['Lola Legado', 'llamar por la tarde', null],
      ['Marta Fernández Gil', '612 345 678', 'tel:612345678'],
    ],
  );

  assert.deepEqual(card.medication, []);
  assert.deepEqual(card.last24h, []);
  assert.deepEqual(Object.keys(card).sort(), [
    'age',
    'allergies',
    'bloodType',
    'doctor',
    'familyContacts',
    'fullName',
    'initials',
    'kind',
    'last24h',
    'lastSyncedAt',
    'lastSyncedLabel',
    'medication',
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
  assert.equal(
    formatLastSynced(new Date(2026, 11, 31, 21, 30).getTime(), newYear),
    'ayer a las 21:30',
  );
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

// --- Medicación actual ---------------------------------------------------------------------

const HOUR = 60 * 60 * 1000;
const WINDOW_START = NOW.getTime() - 24 * HOUR; // 11/11/2026 18:30

function prescription(id, medicationId, patch = {}) {
  return {
    id,
    medicationId,
    doseAmount: 10,
    doseUnit: 'mg',
    frequencyHours: 24,
    intakeTime: '08:30',
    startDate: '2026-01-01',
    endDate: null,
    ...patch,
  };
}

const medications = [
  { id: 'enalapril', name: 'Enalapril', format: 'PILL' },
  { id: 'metformina', name: 'Metformina', format: 'LIQUID' },
  { id: 'heparina', name: 'Heparina', format: 'INJECTION' },
  { id: 'colirio', name: 'Colirio', format: 'DROPS' },
  { id: 'amoxicilina', name: 'Amoxicilina', format: 'PILL' },
];

function medicationOf(prescriptions) {
  return build({ medication: { prescriptions, medications } }).medication;
}

test('medication: prescriptions due in the last 24 h, by name, with dose, route and frequency', () => {
  const items = medicationOf([
    prescription('p-metformina', 'metformina', {
      doseAmount: 500,
      frequencyHours: 12,
      intakeTime: '09:00',
    }),
    prescription('p-enalapril', 'enalapril'),
    prescription('p-heparina', 'heparina', { doseAmount: 0.5, doseUnit: 'ml' }),
    prescription('p-colirio', 'colirio', { doseAmount: 2, doseUnit: 'gotas', frequencyHours: 8 }),
  ]);
  assert.deepEqual(
    items.map((item) => [item.name.text, item.format, item.detail]),
    [
      ['Colirio', 'DROPS', '2 gotas · Gotas · 3 veces al día (00:30, 08:30 y 16:30)'],
      ['Enalapril', 'PILL', '10 mg · Vía oral · 1 vez al día (08:30)'],
      ['Heparina', 'INJECTION', '0,5 ml · Inyectable · 1 vez al día (08:30)'],
      ['Metformina', 'LIQUID', '500 mg · Vía oral · 2 veces al día (09:00 y 21:00)'],
    ],
  );
});

test('medication: finished, not started and day-off prescriptions are not shown', () => {
  const items = medicationOf([
    // Finished before the window.
    prescription('finished', 'enalapril', { endDate: '2026-11-10' }),
    // Last dose yesterday at 08:30, before 18:30: outside the last 24 h.
    prescription('ended-yesterday-morning', 'enalapril', { endDate: '2026-11-11' }),
    // Future prescription (e.g. after a hospital discharge, starts on the 20th).
    prescription('future', 'amoxicilina', { startDate: '2026-11-20', frequencyHours: 8 }),
    // Starts today but the first dose (20:00) has not arrived yet.
    prescription('later-today', 'amoxicilina', { startDate: '2026-11-12', intakeTime: '20:00' }),
    // Every 48 h, doses on the 11th and the 13th: none in the last 24 h.
    prescription('day-off', 'enalapril', {
      startDate: '2026-11-11',
      frequencyHours: 48,
      intakeTime: '08:00',
    }),
  ]);
  assert.deepEqual(items, []);
});

test('medication: a dose due yesterday evening still counts, also on the last day of the prescription', () => {
  const items = medicationOf([
    prescription('ended-yesterday-evening', 'amoxicilina', {
      endDate: '2026-11-11',
      intakeTime: '20:00',
    }),
    prescription('every-48h', 'enalapril', {
      startDate: '2026-11-10',
      frequencyHours: 48,
      intakeTime: '08:00',
    }),
    prescription('ends-today', 'metformina', { endDate: '2026-11-12' }),
  ]);
  assert.deepEqual(
    items.map((item) => [item.key, item.detail]),
    [
      ['ended-yesterday-evening', '10 mg · Vía oral · 1 vez al día (20:00)'],
      ['every-48h', '10 mg · Vía oral · Cada 48 h (08:00)'],
      ['ends-today', '10 mg · Vía oral · 1 vez al día (08:30)'],
    ],
  );
});

test('medication: a dose exactly 24 h ago is included, one a minute earlier is not', () => {
  const yesterdayOnly = { startDate: '2026-11-11', endDate: '2026-11-11' };
  assert.equal(
    medicationOf([prescription('limit', 'enalapril', { ...yesterdayOnly, intakeTime: '18:30' })])
      .length,
    1,
  );
  assert.equal(
    medicationOf([prescription('before', 'enalapril', { ...yesterdayOnly, intakeTime: '18:29' })])
      .length,
    0,
  );
});

test('medication: unknown medication shows "No indicado" and no route', () => {
  const [item] = medicationOf([prescription('orphan', 'missing')]);
  assert.deepEqual(item.name, { text: NOT_PROVIDED, provided: false });
  assert.equal(item.detail, '10 mg · 1 vez al día (08:30)');
});

test('frequency: listed intakes up to 4 a day, otherwise "cada N h"', () => {
  assert.equal(formatFrequency(24, '08:30'), '1 vez al día (08:30)');
  assert.equal(formatFrequency(12, '09:00:00'), '2 veces al día (09:00 y 21:00)');
  assert.equal(formatFrequency(6, '08:00'), '4 veces al día (02:00, 08:00, 14:00 y 20:00)');
  assert.equal(formatFrequency(3, '08:00'), 'Cada 3 h desde las 08:00');
  assert.equal(formatFrequency(5, '08:00'), 'Cada 5 h desde las 08:00');
  assert.equal(formatFrequency(48, '08:00'), 'Cada 48 h (08:00)');
});

// --- Últimas 24 horas ----------------------------------------------------------------------

const logbookUsers = [user('rosa', 'Rosa', 'Muñoz', null), user('pilar', 'Pilar', 'Soler', null)];

function vital(id, at, patch = {}) {
  return {
    id,
    caregiverId: 'rosa',
    type: 'HEART_RATE',
    valuePrimary: 74,
    valueSecondary: null,
    unit: 'lpm',
    measuredAt: at,
    ...patch,
  };
}

function incident(id, at, patch = {}) {
  return {
    id,
    caregiverId: 'rosa',
    type: 'MEDICAL_SITUATION',
    description: 'Se ha mareado al levantarse del sillón.',
    occurredAt: at,
    ...patch,
  };
}

function last24h(vitalSigns, incidents = []) {
  return build({ logbook: { vitalSigns, incidents, users: logbookUsers } }).last24h;
}

test('last 24 h: only the last day, newest first, with time, type, value or description and author', () => {
  const items = last24h(
    [
      vital('spo2', new Date(2026, 10, 12, 17, 14).getTime(), {
        type: 'OXYGEN_SATURATION',
        valuePrimary: 97,
        unit: '%',
      }),
      vital('bp', new Date(2026, 10, 12, 15, 14).getTime(), {
        type: 'BLOOD_PRESSURE',
        valuePrimary: 128,
        valueSecondary: 82,
        unit: 'mmHg',
      }),
      vital('glucose', new Date(2026, 10, 11, 21, 10).getTime(), {
        caregiverId: 'pilar',
        type: 'GLUCOSE',
        valuePrimary: 118,
        unit: 'mg/dL',
      }),
      vital('temp', new Date(2026, 10, 11, 19, 30).getTime(), {
        caregiverId: 'gone',
        type: 'TEMPERATURE',
        valuePrimary: 36.5,
        unit: 'ºC',
      }),
      vital('old', new Date(2026, 10, 11, 17, 30).getTime()),
      vital('other-days', new Date(2026, 10, 9, 10, 0).getTime()),
    ],
    [incident('dizzy', new Date(2026, 10, 12, 11, 20).getTime())],
  );
  assert.deepEqual(
    items.map((item) => [item.timeLabel, item.dayLabel, item.kindLabel, item.text, item.author]),
    [
      ['17:14', 'Hoy', 'CONSTANTE', 'Saturación O₂: 97 %', 'Rosa Muñoz'],
      ['15:14', 'Hoy', 'CONSTANTE', 'Tensión arterial: 128/82 mmHg', 'Rosa Muñoz'],
      ['11:20', 'Hoy', 'INCIDENCIA', 'Se ha mareado al levantarse del sillón.', 'Rosa Muñoz'],
      ['21:10', 'Ayer', 'CONSTANTE', 'Glucosa: 118 mg/dL', 'Pilar Soler'],
      ['19:30', 'Ayer', 'CONSTANTE', 'Temperatura: 36,5 ºC', 'Cuidador'],
    ],
  );
});

test('last 24 h: a record exactly at the 24 h limit is included, one millisecond older is not', () => {
  const items = last24h(
    [vital('limit', WINDOW_START), vital('outside', WINDOW_START - 1)],
    [incident('limit-incident', WINDOW_START), incident('outside-incident', WINDOW_START - 1)],
  );
  assert.deepEqual(items.map((item) => item.key).sort(), [
    'INCIDENT:limit-incident',
    'VITAL_SIGN:limit',
  ]);
});

test('last 24 h: tolerates a few minutes of clock skew but not future records', () => {
  const items = last24h([
    vital('skew', NOW.getTime() + 2 * 60 * 1000),
    vital('future', NOW.getTime() + HOUR),
  ]);
  assert.deepEqual(
    items.map((item) => item.key),
    ['VITAL_SIGN:skew'],
  );
});

test('last 24 h: empty when nothing was recorded; an incident without description shows its type', () => {
  assert.deepEqual(last24h([]), []);
  const [item] = last24h(
    [],
    [incident('fall', NOW.getTime() - HOUR, { type: 'FALL', description: ' ' })],
  );
  assert.equal(item.text, 'Caída');
});

test('PA: offline card shows medication, records with the new one first, and the last sync time', () => {
  const card = build({
    connection: 'offline',
    medication: { prescriptions: [prescription('p-enalapril', 'enalapril')], medications },
    logbook: {
      vitalSigns: [
        vital('earlier', NOW.getTime() - 2 * HOUR),
        vital('new', NOW.getTime(), { valuePrimary: 80 }),
      ],
      incidents: [],
      users: logbookUsers,
    },
  });
  assert.equal(card.offline, true);
  assert.equal(card.lastSyncedLabel, 'hoy a las 17:44');
  assert.equal(card.medication.length, 1);
  assert.equal(card.last24h[0].key, 'VITAL_SIGN:new');
  assert.equal(card.last24h[0].text, 'Pulso: 80 lpm');
});

test('the card never adds assessments of the recorded values', () => {
  const card = build({
    medication: { prescriptions: [prescription('p', 'enalapril')], medications },
    logbook: {
      vitalSigns: [
        vital('high', NOW.getTime() - HOUR, {
          type: 'BLOOD_PRESSURE',
          valuePrimary: 190,
          valueSecondary: 120,
          unit: 'mmHg',
        }),
        vital('low', NOW.getTime() - HOUR, {
          type: 'OXYGEN_SATURATION',
          valuePrimary: 80,
          unit: '%',
        }),
      ],
      incidents: [],
      users: logbookUsers,
    },
  });
  const serialized = allTexts(card).toLowerCase();
  for (const forbidden of ['alto', 'bajo', 'normal', 'alerta', 'riesgo', 'interacc', 'crític']) {
    assert.ok(!serialized.includes(forbidden), `card must not include ${forbidden}`);
  }
});
