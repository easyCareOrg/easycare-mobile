const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  NOT_DETECTED,
  parsePrescriptionScanPayload,
  payloadToMedicationDraft,
  payloadToPrescriptionDraft,
  isDuplicateActivePrescription,
  displayDetected,
  filterPrescriptionScansForDrain,
  isPrescriptionScanDrainCandidate,
} = loadTypescript('src/domain/prescriptionScan.ts');

const {
  hasErrors,
  validateMedication,
  validatePrescription,
  parseDose,
} = loadTypescript('src/domain/medication.ts');

test('parsePrescriptionScanPayload maps AI JSON fields and nulls', () => {
  const payload = parsePrescriptionScanPayload({
    name: 'Paracetamol',
    activeIngredient: 'Paracetamol',
    format: 'PILL',
    doseAmount: 500,
    doseUnit: 'mg',
    frequencyHours: 8,
    intakeTime: null,
    startDate: '2026-03-25',
    endDate: null,
    instructions: 'Con comida',
  });

  assert.equal(payload.name, 'Paracetamol');
  assert.equal(payload.format, 'PILL');
  assert.equal(payload.doseAmount, 500);
  assert.equal(payload.intakeTime, null);
  assert.equal(payload.endDate, null);
});

test('payloadToMedicationDraft and payloadToPrescriptionDraft convert for eMAR', () => {
  const payload = parsePrescriptionScanPayload({
    name: 'Ibuprofeno',
    activeIngredient: null,
    format: 'PILL',
    doseAmount: 400,
    doseUnit: 'mg',
    frequencyHours: 12,
    intakeTime: '09:00',
    startDate: '2026-03-25',
    endDate: '2026-04-25',
    instructions: null,
  });

  const med = payloadToMedicationDraft(payload);
  assert.equal(med.name, 'Ibuprofeno');
  assert.equal(med.format, 'PILL');
  assert.equal(hasErrors(validateMedication(med)), false);

  const rx = payloadToPrescriptionDraft(payload, 'med-1');
  assert.equal(rx.dose, '400 mg');
  assert.equal(rx.frequencyHours, '12');
  assert.equal(rx.intakeTime, '09:00');
  assert.equal(rx.endDate, '2026-04-25');
  assert.equal(hasErrors(validatePrescription(rx)), false);
  assert.ok(parseDose(rx.dose));
});

test('validation blocks Not detected / empty required fields', () => {
  const payload = parsePrescriptionScanPayload({
    name: null,
    activeIngredient: null,
    format: null,
    doseAmount: null,
    doseUnit: null,
    frequencyHours: null,
    intakeTime: null,
    startDate: null,
    endDate: null,
    instructions: null,
  });

  assert.equal(displayDetected(payload.name), NOT_DETECTED);

  const med = payloadToMedicationDraft(payload);
  assert.equal(hasErrors(validateMedication(med)), true);

  const rx = payloadToPrescriptionDraft(payload, 'med-1');
  assert.equal(rx.intakeTime, '');
  assert.equal(hasErrors(validatePrescription(rx)), true);
});

test('isDuplicateActivePrescription matches name + dose + frequency', () => {
  const local = [
    {
      medicationName: 'Paracetamol Extra',
      doseAmount: 500,
      doseUnit: 'mg',
      frequencyHours: 8,
    },
  ];

  assert.equal(
    isDuplicateActivePrescription(local, {
      medicationName: 'paracetamol extra',
      doseAmount: 500,
      doseUnit: 'MG',
      frequencyHours: 8,
    }),
    true,
  );

  assert.equal(
    isDuplicateActivePrescription(local, {
      medicationName: 'Paracetamol Extra',
      doseAmount: 500,
      doseUnit: 'mg',
      frequencyHours: 12,
    }),
    false,
  );

  assert.equal(
    isDuplicateActivePrescription(local, {
      medicationName: 'Ibuprofeno',
      doseAmount: 500,
      doseUnit: 'mg',
      frequencyHours: 8,
    }),
    false,
  );
});

test('drain worker online gate skips all candidates when offline', () => {
  const rows = [
    { urlType: 'LOCAL', processingStatus: 'PENDING', failureCode: null },
    { urlType: 'REMOTE', processingStatus: 'ERROR', failureCode: 'GROQ_ERROR' },
  ];
  assert.deepEqual(filterPrescriptionScansForDrain(rows, false), []);
  assert.equal(filterPrescriptionScansForDrain(rows, true).length, 2);
});

test('drain candidates include LOCAL pending/error and REMOTE GROQ_ERROR only', () => {
  assert.equal(
    isPrescriptionScanDrainCandidate({
      urlType: 'LOCAL',
      processingStatus: 'PENDING',
      failureCode: null,
    }),
    true,
  );
  assert.equal(
    isPrescriptionScanDrainCandidate({
      urlType: 'REMOTE',
      processingStatus: 'ERROR',
      failureCode: 'GROQ_ERROR',
    }),
    true,
  );
  assert.equal(
    isPrescriptionScanDrainCandidate({
      urlType: 'REMOTE',
      processingStatus: 'COMPLETED',
      failureCode: 'UNREADABLE',
    }),
    false,
  );
  assert.equal(
    isPrescriptionScanDrainCandidate({
      urlType: 'REMOTE',
      processingStatus: 'ERROR',
      failureCode: 'UNREADABLE',
    }),
    false,
  );
});
