/**
 * PDF del informe semanal: HTML y nombre de archivo, sin dependencias nativas, para poder
 * comprobarlos con `node --test`. La conversión a PDF y el menú de compartir viven en
 * `src/services/weeklyReportPdf.ts`.
 *
 * La numeración de páginas no va aquí: se añade después, sobre el PDF generado.
 */
import type {
  DoseRecord,
  IncidentRecord,
  VitalAverage,
  WeeklyReport,
  Severity,
} from './weeklyReport';

const TIME_ZONE = 'Europe/Madrid';

export type PdfSeverityStyle = { label: string; color: string; background: string };

export type WeeklyReportPdfLabels = {
  severity: Record<Severity, PdfSeverityStyle>;
  incidentType: Record<string, string>;
  vitalType: Record<string, string>;
  doseStatus: Record<string, string>;
};

export type WeeklyReportPdfInput = {
  report: WeeklyReport;
  elderlyName: string;
  /** "26 oct – 1 nov" */
  rangeLabel: string;
  generatedAt: number;
  /** data URI del logo; si no hay, la cabecera va solo con el texto. */
  logoDataUri: string | null;
  labels: WeeklyReportPdfLabels;
};

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

/** "Informe_Carmen_Lopez_26oct-1nov.pdf": sin tildes, espacios ni caracteres no seguros. */
export function weeklyReportPdfFileName(elderlyName: string, rangeLabel: string): string {
  const name = elderlyName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_]/g, '');
  const range = rangeLabel
    .replace(/\s+/g, '')
    .replace('–', '-')
    .replace(/[^A-Za-z0-9-]/g, '');
  return `Informe_${name}_${range}.pdf`;
}

function formatDay(epochMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(epochMs));
}

function formatTime(epochMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(epochMs));
}

function formatGenerated(epochMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(epochMs));
}

function vitalValue(average: VitalAverage): string {
  const value =
    average.secondary === null ? `${average.primary}` : `${average.primary}/${average.secondary}`;
  return `${value} ${average.unit}`;
}

function doseStatusText(dose: DoseRecord, labels: WeeklyReportPdfLabels): string {
  if (dose.outcome === 'PENDING') {
    return 'Sin registrar';
  }
  const status = labels.doseStatus[dose.outcome] ?? dose.outcome;
  return dose.reason ? `${status} · “${escapeHtml(dose.reason)}”` : status;
}

function incidentHtml(incident: IncidentRecord, labels: WeeklyReportPdfLabels): string {
  const style = labels.severity[incident.severity] ?? labels.severity.LOW;
  const attention = incident.requiresMedicalAttention
    ? '<span class="attention">Atención médica</span>'
    : '';
  const type = labels.incidentType[incident.type] ?? incident.type;
  return `
    <div class="card">
      <div class="row">
        <span class="badge" style="color:${style.color};background:${style.background}">${escapeHtml(style.label)}</span>
        ${attention}
      </div>
      <p class="item-title">${escapeHtml(type)}
        <span class="muted">· ${formatDay(incident.occurredAt)} · ${formatTime(incident.occurredAt)}</span>
      </p>
      <p class="description">${escapeHtml(incident.description)}</p>
    </div>`;
}

function doseHtml(dose: DoseRecord, labels: WeeklyReportPdfLabels): string {
  return `
    <div class="card">
      <p class="item-title">${escapeHtml(dose.medicationName)} ${escapeHtml(dose.doseLabel)}</p>
      <p class="muted">${formatDay(dose.scheduledTime)} · ${formatTime(dose.scheduledTime)}</p>
      <p class="status">${doseStatusText(dose, labels)}</p>
    </div>`;
}

function sectionHtml(title: string, body: string): string {
  return `<section><h2>${escapeHtml(title)}</h2>${body}</section>`;
}

function tasksHtml(report: WeeklyReport): string {
  const { tasks } = report;
  if (tasks.scheduled === 0) {
    return sectionHtml('Tareas', '<p class="muted">Sin tareas programadas</p>');
  }
  const extras = [
    tasks.skipped > 0 ? `${tasks.skipped} saltadas` : null,
    tasks.unrecorded > 0 ? `${tasks.unrecorded} sin registrar` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return sectionHtml(
    'Tareas',
    `<p class="big">${tasks.completed}/${tasks.scheduled} <span class="muted">· ${tasks.percent}%</span></p>
     ${extras ? `<p class="muted">${extras}</p>` : ''}`,
  );
}

function medicationHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  const { medication } = report;
  const summary =
    medication.scheduled === 0
      ? sectionHtml('Medicación', '<p class="muted">Sin dosis programadas</p>')
      : sectionHtml(
          'Medicación',
          `<p class="big">${medication.administered}/${medication.scheduled} <span class="muted">· ${medication.percent}%</span></p>`,
        );
  if (medication.notAdministered.length === 0) {
    return summary;
  }
  const doses = medication.notAdministered.map((dose) => doseHtml(dose, labels)).join('');
  return summary + sectionHtml(`Dosis omitidas (${medication.notAdministered.length})`, doses);
}

function vitalsHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  if (report.vitals.length === 0) {
    return '';
  }
  const rows = report.vitals
    .map(
      (average) => `
        <div class="line">
          <span>${escapeHtml(labels.vitalType[average.type] ?? average.type)}</span>
          <strong>${escapeHtml(vitalValue(average))}</strong>
        </div>`,
    )
    .join('');
  return sectionHtml('Constantes vitales · media', rows);
}

function incidentsHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  if (report.incidents.length === 0) {
    return '';
  }
  const items = report.incidents.map((incident) => incidentHtml(incident, labels)).join('');
  return sectionHtml(`Incidencias (${report.incidents.length})`, items);
}

function summaryHtml(report: WeeklyReport): string {
  const lines = report.summary.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  return sectionHtml('Resumen de la semana', `<ul class="summary">${lines}</ul>`);
}

const STYLES = `
  @page { size: A4; margin: 16mm 14mm 20mm; }
  body { font-family: Helvetica, Arial, sans-serif; color: #1e293b; font-size: 12px; line-height: 1.45; margin: 0; }
  header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 12px; }
  .brand { display: flex; align-items: center; gap: 8px; font-weight: bold; color: #0f766e; font-size: 16px; }
  .brand img { width: 30px; height: 30px; border-radius: 7px; }
  .meta { text-align: right; color: #64748b; font-size: 10px; }
  h1 { font-size: 18px; margin: 0 0 2px; }
  .subtitle { color: #475569; margin: 0 0 12px; }
  h2 { font-size: 13px; color: #475569; margin: 16px 0 6px; break-after: avoid; }
  section { break-inside: auto; }
  .summary { margin: 0; padding-left: 18px; }
  .big { font-size: 18px; font-weight: bold; margin: 2px 0; }
  .muted { color: #64748b; font-weight: normal; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin-bottom: 6px; break-inside: avoid; page-break-inside: avoid; }
  .row { display: flex; gap: 6px; align-items: center; }
  .badge { font-size: 10px; font-weight: bold; border-radius: 10px; padding: 1px 8px; }
  .attention { font-size: 10px; color: #dc2626; font-weight: bold; }
  .item-title { font-weight: bold; margin: 4px 0 2px; }
  .description { margin: 2px 0 0; color: #334155; }
  .status { font-weight: bold; color: #334155; margin: 2px 0 0; }
  .line { display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding: 4px 0; }
`;

export function buildWeeklyReportHtml(input: WeeklyReportPdfInput): string {
  const { report, labels } = input;
  const logo = input.logoDataUri ? `<img src="${input.logoDataUri}" alt="" />` : '';
  const body = [
    summaryHtml(report),
    tasksHtml(report),
    medicationHtml(report, labels),
    vitalsHtml(report, labels),
    incidentsHtml(report, labels),
  ].join('');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>${STYLES}</style>
</head>
<body>
  <header>
    <div class="brand">${logo}<span>easyCare</span></div>
    <div class="meta">Generado ${formatGenerated(input.generatedAt)}</div>
  </header>
  <h1>Informe semanal de cuidados</h1>
  <p class="subtitle">${escapeHtml(input.elderlyName)} · ${escapeHtml(input.rangeLabel)}</p>
  ${body}
</body>
</html>`;
}
