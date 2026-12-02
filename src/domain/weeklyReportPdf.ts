/**
 * PDF del informe semanal: HTML y nombre de archivo, sin dependencias nativas, para poder
 * comprobarlos con `node --test`. La conversión a PDF y el menú de compartir viven en
 * `src/services/weeklyReportPdf.ts`.
 *
 * La numeración de páginas no va aquí: se añade después, sobre el PDF generado.
 */
import { formatVitalUnit } from '@/domain/logbook';
import { getAppLanguage, t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { palette } from '@/theme/tokens';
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
  const stripDiacritics = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const name = stripDiacritics(elderlyName)
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_]/g, '');
  const range = stripDiacritics(rangeLabel)
    .replace(/\s+/g, '')
    .replace('–', '-')
    .replace(/[^A-Za-z0-9-]/g, '');
  return `${t('weeklyReport:pdf.fileNamePrefix')}_${name}_${range}.pdf`;
}

function formatDay(epochMs: number): string {
  return new Intl.DateTimeFormat(getDateBcp47Tag(), {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(epochMs));
}

function formatTime(epochMs: number): string {
  return new Intl.DateTimeFormat(getDateBcp47Tag(), {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(epochMs));
}

function formatGenerated(epochMs: number): string {
  return new Intl.DateTimeFormat(getDateBcp47Tag(), {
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
  const unit = formatVitalUnit(average.unit);
  return unit ? `${value} ${unit}` : value;
}

function doseStatusText(dose: DoseRecord, labels: WeeklyReportPdfLabels): string {
  if (dose.outcome === 'PENDING') {
    return escapeHtml(t('weeklyReport:shared.doseUnrecorded'));
  }
  const status = labels.doseStatus[dose.outcome] ?? dose.outcome;
  return dose.reason ? `${status} · “${escapeHtml(dose.reason)}”` : status;
}

function incidentHtml(incident: IncidentRecord, labels: WeeklyReportPdfLabels): string {
  const style = labels.severity[incident.severity] ?? labels.severity.LOW;
  const attention = incident.requiresMedicalAttention
    ? `<span class="attention">${escapeHtml(t('weeklyReport:shared.medicalAttention'))}</span>`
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
  const title = t('weeklyReport:shared.tasks');
  if (tasks.scheduled === 0) {
    return sectionHtml(
      title,
      `<div class="card"><p class="muted">${escapeHtml(t('weeklyReport:shared.noTasks'))}</p></div>`,
    );
  }
  const extras = escapeHtml(
    [
      tasks.skipped > 0 ? t('weeklyReport:shared.skipped', { total: tasks.skipped }) : null,
      tasks.unrecorded > 0
        ? t('weeklyReport:shared.unrecorded', { total: tasks.unrecorded })
        : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );
  return sectionHtml(
    title,
    `<div class="card">
       <p class="big">${tasks.completed}/${tasks.scheduled} <span class="muted">· ${tasks.percent}%</span></p>
       ${extras ? `<p class="muted">${extras}</p>` : ''}
     </div>`,
  );
}

function medicationHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  const { medication } = report;
  const title = t('weeklyReport:shared.medication');
  const summary =
    medication.scheduled === 0
      ? sectionHtml(
          title,
          `<div class="card"><p class="muted">${escapeHtml(t('weeklyReport:shared.noDoses'))}</p></div>`,
        )
      : sectionHtml(
          title,
          `<div class="card">
             <p class="big">${medication.administered}/${medication.scheduled} <span class="muted">· ${medication.percent}%</span></p>
           </div>`,
        );
  if (medication.notAdministered.length === 0) {
    return summary;
  }
  const doses = medication.notAdministered.map((dose) => doseHtml(dose, labels)).join('');
  return (
    summary +
    sectionHtml(
      t('weeklyReport:pdf.omittedDoses', { total: medication.notAdministered.length }),
      doses,
    )
  );
}

function formatVitalCount(count: number): string {
  return t('weeklyReport:shared.vitalCount', { count });
}

function vitalsHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  if (report.vitals.length === 0) {
    return '';
  }
  const tiles = report.vitals
    .map((average) => {
      const label =
        average.type === 'CUSTOM' && average.customName
          ? average.customName
          : (labels.vitalType[average.type] ?? average.type);
      return `
        <div class="vital-tile">
          <span class="vital-label">${escapeHtml(label)}</span>
          <strong class="vital-value">${escapeHtml(vitalValue(average))}</strong>
          <span class="vital-meta">${escapeHtml(formatVitalCount(average.count))}</span>
        </div>`;
    })
    .join('');
  return sectionHtml(t('weeklyReport:pdf.vitals'), `<div class="vitals-grid">${tiles}</div>`);
}

function incidentsHtml(report: WeeklyReport, labels: WeeklyReportPdfLabels): string {
  if (report.incidents.length === 0) {
    return '';
  }
  const items = report.incidents.map((incident) => incidentHtml(incident, labels)).join('');
  return sectionHtml(t('weeklyReport:pdf.incidents', { total: report.incidents.length }), items);
}

function summaryHtml(report: WeeklyReport): string {
  const lines = report.summary.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  return sectionHtml(
    t('weeklyReport:shared.summaryTitle'),
    `<div class="summary-box"><ul class="summary">${lines}</ul></div>`,
  );
}

/* Paleta alineada con el Design System de easyCare (tema Coordinador azul). */
const STYLES = `
  @page { size: A4; margin: 16mm 14mm 20mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; color: ${palette.neutral.ink}; font-size: 12px; line-height: 1.5; margin: 0; }
  header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid ${palette.coordinator.dark}; padding-bottom: 10px; margin-bottom: 14px; }
  .brand { display: flex; align-items: center; gap: 8px; font-family: Georgia, 'Times New Roman', serif; font-weight: bold; color: ${palette.coordinator.dark}; font-size: 18px; }
  .brand img { width: 30px; height: 30px; border-radius: 8px; }
  .meta { text-align: right; color: ${palette.neutral.muted}; font-size: 10px; background: ${palette.neutral.cardGray}; border-radius: 999px; padding: 3px 10px; }
  h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 20px; font-weight: 600; color: ${palette.coordinator.dark}; margin: 0 0 3px; }
  .subtitle { color: ${palette.neutral.muted}; font-size: 12px; margin: 0 0 14px; }
  h2 { font-family: Georgia, 'Times New Roman', serif; font-size: 14px; font-weight: 600; color: ${palette.coordinator.dark}; margin: 16px 0 8px; break-after: avoid; }
  section { break-inside: auto; }
  .summary-box { background: ${palette.coordinator.soft}; border-radius: 14px; padding: 10px 14px; }
  .summary { margin: 0; padding-left: 18px; color: ${palette.neutral.ink}; }
  .summary li { margin-bottom: 3px; }
  .summary li:last-child { margin-bottom: 0; }
  .big { font-size: 19px; font-weight: bold; color: ${palette.neutral.ink}; margin: 2px 0; }
  .muted { color: ${palette.neutral.muted}; font-weight: normal; }
  .card { border: 1.5px solid ${palette.coordinator.border}; border-radius: 14px; padding: 9px 12px; margin-bottom: 7px; background: ${palette.neutral.surface}; break-inside: avoid; page-break-inside: avoid; }
  .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .badge { font-size: 10px; font-weight: 600; border-radius: 999px; padding: 2px 9px; }
  .attention { font-size: 10px; color: ${palette.status.danger}; background: ${palette.status.dangerSoft}; border: 1px solid ${palette.status.dangerBorder}; border-radius: 999px; padding: 1px 8px; font-weight: 600; }
  .item-title { font-weight: 600; color: ${palette.neutral.ink}; margin: 5px 0 2px; }
  .description { margin: 3px 0 0; color: ${palette.neutral.ink}; font-style: italic; }
  .status { font-weight: 600; color: ${palette.neutral.ink}; background: ${palette.accent.yellowSoft}; border-radius: 8px; padding: 4px 8px; margin: 5px 0 0; display: inline-block; font-size: 11px; }
  .vitals-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .vital-tile { background: ${palette.neutral.cardGray}; border-radius: 14px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; break-inside: avoid; page-break-inside: avoid; }
  .vital-label { font-size: 11px; color: ${palette.neutral.muted}; }
  .vital-value { font-size: 15px; color: ${palette.coordinator.dark}; }
  .vital-meta { font-size: 10px; color: ${palette.neutral.muted}; }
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
<html lang="${getAppLanguage()}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>${STYLES}</style>
</head>
<body>
  <header>
    <div class="brand">${logo}<span>easyCare</span></div>
    <div class="meta">${escapeHtml(t('weeklyReport:shared.generated', { date: formatGenerated(input.generatedAt) }))}</div>
  </header>
  <h1>${escapeHtml(t('weeklyReport:pdf.title'))}</h1>
  <p class="subtitle">${escapeHtml(input.elderlyName)} · ${escapeHtml(input.rangeLabel)}</p>
  ${body}
</body>
</html>`;
}
