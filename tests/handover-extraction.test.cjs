const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  EXTRACTION_DISPLAY_ORDER,
  formatHandoverAudioDuration,
  formatHandoverRecordedAt,
  getExtractionStatusVisual,
  getHandoverProcessingStatusMeta,
  parsePayload,
  sortExtractionsForDisplay,
} = loadTypescript('src/domain/handoverExtraction.ts');

const { isConfirmableExtractionType } = loadTypescript('src/domain/handoverExtractionHandlers.ts');

test('getHandoverProcessingStatusMeta returns Spanish labels and in-progress flags for all statuses', () => {
  assert.equal(getHandoverProcessingStatusMeta('PENDING').label, 'Pendiente de subir');
  assert.equal(getHandoverProcessingStatusMeta('PENDING').isInProgress, false);

  for (const status of ['UPLOADING', 'UPLOADED', 'PROCESSING', 'EXTRACTING']) {
    const meta = getHandoverProcessingStatusMeta(status);
    assert.equal(meta.isInProgress, true);
    assert.equal(meta.tone, 'brand');
  }

  const completed = getHandoverProcessingStatusMeta('COMPLETED');
  assert.equal(completed.label, 'Completado');
  assert.equal(completed.tone, 'success');
  assert.equal(completed.isInProgress, false);

  const errored = getHandoverProcessingStatusMeta('ERROR');
  assert.equal(errored.label, 'Error al procesar');
  assert.equal(errored.tone, 'danger');
  assert.equal(errored.isInProgress, false);

  // Unknown value falls back safely
  assert.equal(getHandoverProcessingStatusMeta('UNKNOWN_STATUS').label, 'Pendiente de subir');
});

test('getExtractionStatusVisual maps every extraction status to DS tone and actionable flag', () => {
  assert.deepEqual(getExtractionStatusVisual('PENDING_REVIEW'), {
    label: 'Pendiente',
    tone: 'warning',
    isActionable: true,
  });
  assert.deepEqual(getExtractionStatusVisual('CONFIRMED'), {
    label: 'Confirmado',
    tone: 'success',
    isActionable: false,
  });
  assert.deepEqual(getExtractionStatusVisual('DISMISSED'), {
    label: 'Descartado',
    tone: 'neutral',
    isActionable: false,
  });
  assert.deepEqual(getExtractionStatusVisual('DUPLICATE'), {
    label: 'Ya registrado',
    tone: 'brand',
    isActionable: true,
  });
});

test('sortExtractionsForDisplay keeps canonical category order and stable intra-category order', () => {
  const input = [
    { id: 'n1', type: 'NOTE' },
    { id: 'v1', type: 'VITAL_SIGN' },
    { id: 't1', type: 'TASK' },
    { id: 'm1', type: 'MEDICATION_LOG' },
    { id: 'i1', type: 'INCIDENT' },
    { id: 't2', type: 'TASK' },
  ];

  assert.deepEqual(EXTRACTION_DISPLAY_ORDER, [
    'TASK',
    'INCIDENT',
    'MEDICATION_LOG',
    'VITAL_SIGN',
    'NOTE',
  ]);

  const sorted = sortExtractionsForDisplay(input);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['t1', 't2', 'i1', 'm1', 'v1', 'n1'],
  );
});

test('isConfirmableExtractionType allows MVP types and excludes NOTE', () => {
  assert.equal(isConfirmableExtractionType('TASK'), true);
  assert.equal(isConfirmableExtractionType('INCIDENT'), true);
  assert.equal(isConfirmableExtractionType('MEDICATION_LOG'), true);
  assert.equal(isConfirmableExtractionType('VITAL_SIGN'), true);
  assert.equal(isConfirmableExtractionType('NOTE'), false);
});

test('formatHandoverRecordedAt formats Hoy, Ayer, same-year and other-year dates cleanly', () => {
  const ref = new Date(2026, 10, 27, 15, 0); // 27 nov 2026 15:00
  assert.equal(formatHandoverRecordedAt(new Date(2026, 10, 27, 9, 5), ref), 'Hoy · 09:05');
  assert.equal(formatHandoverRecordedAt(new Date(2026, 10, 26, 20, 30), ref), 'Ayer · 20:30');
  assert.equal(formatHandoverRecordedAt(new Date(2026, 10, 20, 14, 15), ref), '20 nov · 14:15');
  assert.equal(formatHandoverRecordedAt(new Date(2025, 10, 20, 8, 0), ref), '20 nov 2025 · 08:00');
  assert.equal(formatHandoverRecordedAt(null, ref), null);
});

test('formatHandoverAudioDuration formats seconds into m:ss or returns null when invalid', () => {
  assert.equal(formatHandoverAudioDuration(0), null);
  assert.equal(formatHandoverAudioDuration(-3), null);
  assert.equal(formatHandoverAudioDuration(null), null);
  assert.equal(formatHandoverAudioDuration(7), '0:07');
  assert.equal(formatHandoverAudioDuration(74), '1:14');
  assert.equal(formatHandoverAudioDuration(125.4), '2:05');
});

test('parsePayload safely handles valid and malformed JSON', () => {
  assert.deepEqual(parsePayload('{"title":"Paseo"}'), { title: 'Paseo' });
  assert.deepEqual(parsePayload('{bad json'), {});
});
