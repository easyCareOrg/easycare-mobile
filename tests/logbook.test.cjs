const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  buildLogbookFeed,
  buildLogbookWeekStripDays,
  formatLogbookDatePillLabel,
  formatLogbookEntryMeta,
  formatVitalValueWithUnit,
  getVitalSignDisplayLabel,
  isPrescriptionActiveOnIsoDate,
  toLocalDateKey,
} = loadTypescript('src/domain/logbook.ts');

test('getVitalSignDisplayLabel returns Figma copy without changing VITAL_SIGN_TYPES contracts', () => {
  assert.equal(getVitalSignDisplayLabel('BLOOD_PRESSURE'), 'Presión arterial');
  assert.equal(getVitalSignDisplayLabel('HEART_RATE'), 'Frecuencia cardíaca');
  assert.equal(getVitalSignDisplayLabel('TEMPERATURE'), 'Temperatura');
  assert.equal(getVitalSignDisplayLabel('OXYGEN_SATURATION'), 'Saturación O₂');
  assert.equal(getVitalSignDisplayLabel('GLUCOSE'), 'Glucosa');
});

test('formatVitalValueWithUnit and formatLogbookEntryMeta match Figma format', () => {
  assert.equal(formatVitalValueWithUnit('37.5', 'ºC'), '37.5ºC');
  assert.equal(formatVitalValueWithUnit('97', '%'), '97%');
  assert.equal(formatVitalValueWithUnit('110/70', 'mmHg'), '110/70 mmHg');
  assert.equal(formatVitalValueWithUnit('74', 'lpm'), '74 lpm');
  assert.equal(formatLogbookEntryMeta('Carlos', '09:35'), 'Carlos 09:35');
});

test('formatLogbookDatePillLabel resolves Hoy, Ayer, same-year and other-year dates', () => {
  const today = new Date(2026, 10, 26); // 26 nov 2026
  assert.equal(formatLogbookDatePillLabel(new Date(2026, 10, 26), today), 'Hoy');
  assert.equal(formatLogbookDatePillLabel(new Date(2026, 10, 25), today), 'Ayer');
  assert.equal(formatLogbookDatePillLabel(new Date(2026, 10, 20), today), 'Vie 20 nov');
  assert.equal(formatLogbookDatePillLabel(new Date(2025, 10, 20), today), '20 nov 2025');
});

test('buildLogbookWeekStripDays builds Mon–Sun with medical visit, medication, selection and future flags', () => {
  const today = new Date(2026, 10, 26); // Thu 26 Nov 2026 (Mon is 23, Sun is 29)
  const selected = new Date(2026, 10, 24); // Tue 24 Nov 2026
  const visitKeys = new Set(['2026-11-27']);
  const medKeys = new Set(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);

  const days = buildLogbookWeekStripDays(today, selected, visitKeys, medKeys);
  assert.equal(days.length, 7);
  assert.equal(days[0].weekdayLabel, 'Lun');
  assert.equal(days[0].dayNumber, 23);
  assert.equal(days[0].id, '2026-11-23');
  assert.equal(days[0].hasSoftHighlight, true);
  assert.equal(days[0].disabled, false);

  assert.equal(days[1].selected, true);
  assert.equal(days[3].id, toLocalDateKey(today));
  assert.equal(days[3].disabled, false);

  // Friday 27 is in the future (disabled) and has a medical visit (highlighted)
  assert.equal(days[4].id, '2026-11-27');
  assert.equal(days[4].highlighted, true);
  assert.equal(days[4].disabled, true);
  assert.equal(days[6].weekdayLabel, 'Dom');
  assert.equal(days[6].dayNumber, 29);
});

test('isPrescriptionActiveOnIsoDate respects start and optional end dates', () => {
  assert.equal(isPrescriptionActiveOnIsoDate('2026-11-20', null, '2026-11-26'), true);
  assert.equal(isPrescriptionActiveOnIsoDate('2026-11-27', null, '2026-11-26'), false);
  assert.equal(isPrescriptionActiveOnIsoDate('2026-11-01', '2026-11-25', '2026-11-26'), false);
  assert.equal(isPrescriptionActiveOnIsoDate('2026-11-01', '2026-11-26', '2026-11-26'), true);
});

test('buildLogbookFeed supports all 4 tabs and scopes vital filter chips to VITALS tab', () => {
  const vitals = [
    {
      id: 'v1',
      type: 'TEMPERATURE',
      label: 'Temperatura',
      valueDisplay: '37.5',
      unit: 'ºC',
      userName: 'Carlos',
      time: '10:00',
      measuredAt: new Date(2026, 10, 26, 10, 0),
    },
    {
      id: 'v2',
      type: 'HEART_RATE',
      label: 'Pulso',
      valueDisplay: '72',
      unit: 'lpm',
      userName: 'Carlos',
      time: '10:05',
      measuredAt: new Date(2026, 10, 26, 10, 5),
    },
  ];
  const incidents = [
    {
      id: 'i1',
      type: 'FALL',
      typeLabel: 'Caída',
      severity: 'LOW',
      severityLabel: 'Leve',
      userName: 'Carlos',
      time: '09:00',
      description: 'Se tropezó con un escalón.',
      requiresMedicalAttention: false,
      occurredAt: new Date(2026, 10, 26, 9, 0),
    },
  ];
  const turnovers = [
    {
      id: 't1',
      userName: 'Carlos',
      dateStr: '2026-11-26',
      time: '09:35',
      audioUrl: 'file:///audio.m4a',
      localAudioPath: 'file:///audio.m4a',
      urlType: 'LOCAL',
      processingStatus: 'COMPLETED',
      tags: [],
      excerpt: 'Turno tranquilo.',
      recordedAt: new Date(2026, 10, 26, 9, 35),
    },
  ];

  // ALL shows all entries newest-first, ignoring selectedVitalTypes (chips only active in VITALS tab)
  const all = buildLogbookFeed({
    activeTab: 'ALL',
    dayVitalSigns: vitals,
    dayIncidents: incidents,
    dayTurnovers: turnovers,
    selectedVitalTypes: ['TEMPERATURE'],
  });
  assert.deepEqual(
    all.map((entry) => entry.id),
    ['vital-v2', 'vital-v1', 'turnover-t1', 'incident-i1'],
  );

  // VITALS applies selectedVitalTypes
  const filteredVitals = buildLogbookFeed({
    activeTab: 'VITALS',
    dayVitalSigns: vitals,
    dayIncidents: incidents,
    dayTurnovers: turnovers,
    selectedVitalTypes: ['TEMPERATURE'],
  });
  assert.deepEqual(
    filteredVitals.map((entry) => entry.id),
    ['vital-v1'],
  );

  // INCIDENTS returns only incidents
  const onlyIncidents = buildLogbookFeed({
    activeTab: 'INCIDENTS',
    dayVitalSigns: vitals,
    dayIncidents: incidents,
    dayTurnovers: turnovers,
    selectedVitalTypes: [],
  });
  assert.deepEqual(
    onlyIncidents.map((entry) => entry.id),
    ['incident-i1'],
  );

  // TURNOVERS (4th Figma tab) returns only turnovers
  const onlyTurnovers = buildLogbookFeed({
    activeTab: 'TURNOVERS',
    dayVitalSigns: vitals,
    dayIncidents: incidents,
    dayTurnovers: turnovers,
    selectedVitalTypes: [],
  });
  assert.deepEqual(
    onlyTurnovers.map((entry) => entry.id),
    ['turnover-t1'],
  );
});
