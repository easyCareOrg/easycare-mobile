const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { buildWeeklyReportHtml, escapeHtml, weeklyReportPdfFileName } = loadTypescript(
  'src/domain/weeklyReportPdf.ts',
);
const { buildWeeklyReport } = loadTypescript('src/domain/weeklyReport.ts');

const LABELS = {
  severity: {
    LOW: { label: 'Leve', color: '#047857', background: '#d1fae5' },
    MEDIUM: { label: 'Moderada', color: '#92400e', background: '#fef3c7' },
    HIGH: { label: 'Grave', color: '#9a3412', background: '#ffedd5' },
    CRITICAL: { label: 'Urgente', color: '#9f1239', background: '#ffe4e6' },
  },
  incidentType: { FALL: 'Caída' },
  vitalType: { BLOOD_PRESSURE: 'Tensión arterial' },
  doseStatus: { OMITTED: 'Omitido', REFUSED: 'Rechazado' },
};

const RANGE = { from: '2026-10-26', to: '2026-11-01' };

function emptyReport() {
  return buildWeeklyReport(
    { range: RANGE, taskOutcomes: [], doses: [], readings: [], incidents: [] },
    { severity: {}, incidentType: {} },
  );
}

// En UTC y no en hora local: el HTML formatea en Europe/Madrid (UTC+1 en noviembre) y el test debe
// dar lo mismo en cualquier zona horaria, también en el CI.
const GENERATED_AT = Date.UTC(2026, 10, 2, 9, 30);

test('el nombre del archivo sigue el formato Informe_<Nombre>_<rango>.pdf sin tildes ni espacios', () => {
  assert.equal(
    weeklyReportPdfFileName('Carmen López', '26 oct – 1 nov'),
    'Informe_Carmen_Lopez_26oct-1nov.pdf',
  );
  assert.equal(
    weeklyReportPdfFileName('María José  Núñez/Pérez', '26 oct – 1 nov'),
    'Informe_Maria_Jose_NunezPerez_26oct-1nov.pdf',
  );
  assert.equal(
    weeklyReportPdfFileName('Carmen López', '1 de març – 7 de març'),
    'Informe_Carmen_Lopez_1demarc-7demarc.pdf',
  );
});

test('escapeHtml neutraliza caracteres especiales', () => {
  assert.equal(
    escapeHtml('<b>"Ana" & \'Lu\'</b>'),
    '&lt;b&gt;&quot;Ana&quot; &amp; &#39;Lu&#39;&lt;/b&gt;',
  );
});

test('el HTML no incluye secciones sin datos ni tablas vacías', () => {
  const html = buildWeeklyReportHtml({
    report: emptyReport(),
    elderlyName: 'Carmen López',
    rangeLabel: '26 oct – 1 nov',
    generatedAt: GENERATED_AT,
    logoDataUri: null,
    labels: LABELS,
  });

  assert.match(html, /Sin tareas programadas/);
  assert.match(html, /Sin dosis programadas/);
  assert.doesNotMatch(html, /Incidencias \(/);
  assert.doesNotMatch(html, /Dosis omitidas/);
  assert.doesNotMatch(html, /Constantes vitales/);
  assert.doesNotMatch(html, /<img/);
});

test('el HTML muestra totales, dosis omitidas, incidencias en orden y escapa el texto libre', () => {
  const report = buildWeeklyReport(
    {
      range: RANGE,
      taskOutcomes: ['COMPLETED', 'SKIPPED', 'PENDING'],
      doses: [
        {
          medicationName: 'Omeprazol',
          doseLabel: '20 mg',
          scheduledTime: new Date(2026, 9, 27, 8, 0).getTime(),
          outcome: 'OMITTED',
          reason: 'Dormía <3',
        },
      ],
      readings: [
        { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 130, secondary: 80 },
        { type: 'BLOOD_PRESSURE', unit: 'mmHg', primary: 126, secondary: 84 },
      ],
      incidents: [
        {
          id: 'a',
          type: 'FALL',
          severity: 'LOW',
          description: 'Leve',
          occurredAt: new Date(2026, 9, 29, 9, 0).getTime(),
          requiresMedicalAttention: false,
        },
        {
          id: 'b',
          type: 'FALL',
          severity: 'CRITICAL',
          description: 'Golpe <en la cabeza>',
          occurredAt: new Date(2026, 9, 28, 9, 0).getTime(),
          requiresMedicalAttention: true,
        },
      ],
    },
    { severity: {}, incidentType: {} },
  );

  const html = buildWeeklyReportHtml({
    report,
    elderlyName: 'Carmen López',
    rangeLabel: '26 oct – 1 nov',
    generatedAt: GENERATED_AT,
    logoDataUri: 'data:image/png;base64,AAAA',
    labels: LABELS,
  });

  assert.match(html, /1\/3 <span class="muted">· 33%<\/span>/);
  assert.match(html, /Dosis omitidas \(1\)/);
  assert.match(html, /Omeprazol 20 mg/);
  assert.match(html, /Omitido · “Dormía &lt;3”/);
  assert.match(html, /Constantes vitales · media/);
  assert.match(html, /128\/82 mmHg/);
  assert.match(html, /Incidencias \(2\)/);
  assert.match(html, /Golpe &lt;en la cabeza&gt;/);
  assert.ok(html.indexOf('Urgente') < html.indexOf('Leve'));
  assert.match(html, /<img src="data:image\/png;base64,AAAA"/);
  assert.match(html, /Generado 2 nov 2026, 10:30/);
});
