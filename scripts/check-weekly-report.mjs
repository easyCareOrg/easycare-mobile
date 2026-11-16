// One-off check for src/domain/weeklyReport.ts. Run with: node scripts/check-weekly-report.mjs
// (Node >= 22.18 / 23.6 runs the .ts file directly with type stripping.)
// Las fechas se comprueban en hora de Madrid, donde cambia la hora a finales de octubre.
process.env.TZ = 'Europe/Madrid';

import assert from 'node:assert/strict';
import {
  averageVitals,
  buildWeeklyReport,
  dayStart,
  daysInRange,
  formatRangeLabel,
  rangeBounds,
  summarizeMedication,
  summarizeTasks,
  weekRange,
} from '../src/domain/weeklyReport.ts';

const labels = {
  severity: { LOW: 'Leve', MEDIUM: 'Moderada', HIGH: 'Grave', CRITICAL: 'Urgente' },
  incidentType: { FALL: 'Caída', BEHAVIORAL_CHANGE: 'Cambio de conducta', OTHER: 'Otra' },
};

// Hoy es 2 nov a las 09:00: "hace N días" es 2 nov − N.
const TODAY = '2026-11-02';
const at = (date, hour, minute = 0) => dayStart(date) + (hour * 60 + minute) * 60_000;
const daysAgo = (n, hour = 9) => at(`2026-11-${String(2 - n).padStart(2, '0')}`, hour);

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok  ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

check('rango de hoy 2 nov: 26 oct – 1 nov, hoy fuera', () => {
  const range = weekRange(TODAY);
  assert.deepEqual(range, { from: '2026-10-26', to: '2026-11-01' });
  assert.equal(formatRangeLabel(range), '26 oct – 1 nov');
  assert.equal(daysInRange(range).length, 7);
});

check('rango del 27 oct cruza el cambio de hora (25 h ese día): 169 h, no 168', () => {
  const range = weekRange('2026-10-27');
  assert.deepEqual(range, { from: '2026-10-20', to: '2026-10-26' });
  const [start, end] = rangeBounds(range);
  assert.equal(end - start, 169 * 60 * 60_000);
  assert.equal(new Date(start).getHours(), 0);
  assert.equal(new Date(end).getHours(), 0);
});

check('incidencias: 5 dentro del rango, orden gravedad y luego más reciente', () => {
  const incidents = [
    {
      id: 'a',
      type: 'FALL',
      severity: 'LOW',
      description: 'Desorientación',
      occurredAt: daysAgo(6),
      requiresMedicalAttention: false,
    },
    {
      id: 'b',
      type: 'FALL',
      severity: 'CRITICAL',
      description: 'Golpe en la cabeza',
      occurredAt: daysAgo(5),
      requiresMedicalAttention: true,
    },
    {
      id: 'c',
      type: 'OTHER',
      severity: 'MEDIUM',
      description: 'Rechazo de comida',
      occurredAt: daysAgo(3),
      requiresMedicalAttention: false,
    },
    {
      id: 'd',
      type: 'FALL',
      severity: 'HIGH',
      description: 'Caída en el baño',
      occurredAt: daysAgo(2),
      requiresMedicalAttention: false,
    },
    {
      id: 'e',
      type: 'BEHAVIORAL_CHANGE',
      severity: 'MEDIUM',
      description: 'Agitación nocturna',
      occurredAt: daysAgo(1, 23),
      requiresMedicalAttention: false,
    },
  ];
  const report = buildWeeklyReport(
    { range: weekRange(TODAY), taskOutcomes: [], doses: [], readings: [], incidents },
    labels,
  );
  assert.equal(report.incidents.length, 5);
  assert.deepEqual(
    report.incidents.map((incident) => incident.id),
    ['b', 'd', 'e', 'c', 'a'],
  );
  assert.ok(report.summary.some((line) => line.includes('Urgente: Caída')));
  assert.ok(report.summary.some((line) => line.includes('Grave: Caída')));
  assert.ok(report.summary.some((line) => line.includes('Requiere atención médica')));
});

check('sin incidencias: lista vacía y el resumen no aparece como "(0)"', () => {
  const report = buildWeeklyReport(
    { range: weekRange(TODAY), taskOutcomes: [], doses: [], readings: [], incidents: [] },
    labels,
  );
  assert.equal(report.incidents.length, 0);
  assert.ok(report.summary.every((line) => !line.includes('Incidencias: 0')));
});

check('constantes: tensión promediada por separado y redondeada, sin glucosa', () => {
  const averages = averageVitals([
    { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 130, secondary: 80 },
    { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 126, secondary: 84 },
    { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 131, secondary: 83 },
    { type: 'HEART_RATE', unit: 'lpm', primary: 72, secondary: null },
  ]);
  assert.deepEqual(averages, [
    { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 129, secondary: 82, count: 3 },
    { type: 'HEART_RATE', unit: 'lpm', primary: 72, secondary: null, count: 1 },
  ]);
});

check('constantes: unidades distintas no se promedian juntas', () => {
  const averages = averageVitals([
    { type: 'GLUCOSE', unit: 'mg/dL', primary: 100, secondary: null },
    { type: 'GLUCOSE', unit: 'mmol/L', primary: 5.5, secondary: null },
    { type: 'GLUCOSE', unit: 'mg/dL', primary: 120, secondary: null },
  ]);
  assert.equal(averages.length, 2);
  assert.deepEqual(
    averages.find((average) => average.unit === 'mg/dL'),
    { type: 'GLUCOSE', unit: 'mg/dL', primary: 110, secondary: null, count: 2 },
  );
});

check('medicación: 26/28, omitida con motivo y sin registrar; hoy no cuenta', () => {
  const administered = Array.from({ length: 26 }, (_, index) => ({
    medicationName: 'Omeprazol',
    doseLabel: '20 mg',
    scheduledTime: at('2026-10-27', 8) + index * 60_000,
    outcome: 'ADMINISTERED',
    reason: null,
  }));
  const doses = [
    ...administered,
    {
      medicationName: 'Omeprazol',
      doseLabel: '20 mg',
      scheduledTime: at('2026-10-30', 8),
      outcome: 'OMITTED',
      reason: 'Dormía',
    },
    {
      medicationName: 'Omeprazol',
      doseLabel: '20 mg',
      scheduledTime: at('2026-10-31', 8),
      outcome: 'PENDING',
      reason: null,
    },
  ];
  const medication = summarizeMedication(doses);
  assert.equal(medication.scheduled, 28);
  assert.equal(medication.administered, 26);
  assert.equal(medication.percent, 93);
  assert.deepEqual(
    medication.notAdministered.map((dose) => [dose.outcome, dose.reason]),
    [
      ['OMITTED', 'Dormía'],
      ['PENDING', null],
    ],
  );
});

check('medicación sin dosis: porcentaje nulo, no NaN', () => {
  const medication = summarizeMedication([]);
  assert.equal(medication.scheduled, 0);
  assert.equal(medication.percent, null);
});

check('tareas: 45/50 · 90%, saltadas y sin registrar por separado', () => {
  const outcomes = [
    ...Array(45).fill('COMPLETED'),
    ...Array(3).fill('SKIPPED'),
    ...Array(2).fill('PENDING'),
  ];
  assert.deepEqual(summarizeTasks(outcomes), {
    scheduled: 50,
    completed: 45,
    skipped: 3,
    unrecorded: 2,
    percent: 90,
  });
});

check('informe vacío: sin datos y sin porcentajes', () => {
  const report = buildWeeklyReport(
    { range: weekRange(TODAY), taskOutcomes: [], doses: [], readings: [], incidents: [] },
    labels,
  );
  assert.equal(report.hasData, false);
  assert.equal(report.tasks.percent, null);
  assert.equal(report.medication.percent, null);
});

console.log(`\n${passed} comprobaciones correctas.`);
