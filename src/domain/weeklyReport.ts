/**
 * Informe semanal: agregados de los últimos 7 días sin dependencias de WatermelonDB ni React,
 * para poder comprobarlos con `node scripts/check-weekly-report.mjs`.
 *
 * Solo cuenta, promedia y ordena lo registrado. No valora ni interpreta datos clínicos.
 * Las fechas son días locales "yyyy-MM-dd". No importar otros módulos locales: Node lo ejecuta
 * directamente con type stripping.
 */

export type WeekRange = {
  /** "yyyy-MM-dd", incluida. */
  from: string;
  /** "yyyy-MM-dd", incluida. */
  to: string;
};

export type TaskOutcome = 'PENDING' | 'COMPLETED' | 'SKIPPED';

export type TasksSummary = {
  scheduled: number;
  completed: number;
  skipped: number;
  /** Programadas sin marcar: PENDING, o sin registro en absoluto. */
  unrecorded: number;
  /** null cuando no hay tareas programadas. */
  percent: number | null;
};

export type DoseOutcome = 'PENDING' | 'ADMINISTERED' | 'OMITTED' | 'REFUSED';

export type DoseRecord = {
  medicationName: string;
  doseLabel: string;
  /** Hora prevista, epoch ms. */
  scheduledTime: number;
  outcome: DoseOutcome;
  /** Motivo sin prefijo, solo si hay registro. */
  reason: string | null;
};

export type MedicationSummary = {
  scheduled: number;
  administered: number;
  percent: number | null;
  /** Omitidas, rechazadas y sin registrar, en orden cronológico. */
  notAdministered: DoseRecord[];
};

export type VitalReading = {
  type: string;
  unit: string;
  primary: number;
  secondary: number | null;
  customVitalTypeId?: string | null;
  customName?: string | null;
};

export type VitalAverage = {
  type: string;
  unit: string;
  primary: number;
  secondary: number | null;
  count: number;
  customVitalTypeId?: string | null;
  customName?: string | null;
};

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IncidentRecord = {
  id: string;
  type: string;
  severity: Severity;
  description: string;
  /** Epoch ms. */
  occurredAt: number;
  requiresMedicalAttention: boolean;
};

export type WeeklySummaryText = {
  noTasks: string;
  tasks: (completed: number, scheduled: number) => string;
  noDoses: string;
  medication: (administered: number, scheduled: number) => string;
  noIncidents: string;
  incidents: (total: number, breakdown: string) => string;
  highlight: (severity: string, type: string, date: string) => string;
  medicalAttention: string;
};

export type WeeklyLabels = {
  severity: Record<Severity, string>;
  incidentType: Record<string, string>;
  /** BCP-47 tag for dates; Spanish month abbreviations when omitted. */
  locale?: string;
  /** Spanish when omitted: this module cannot import i18n (see header). */
  summary?: WeeklySummaryText;
};

const SPANISH_SUMMARY_TEXT: WeeklySummaryText = {
  noTasks: 'Sin tareas programadas.',
  tasks: (completed, scheduled) => `Tareas: ${completed} de ${scheduled} completadas.`,
  noDoses: 'Sin dosis programadas.',
  medication: (administered, scheduled) =>
    `Medicación: ${administered} de ${scheduled} dosis administradas.`,
  noIncidents: 'Sin incidencias registradas.',
  incidents: (total, breakdown) => `Incidencias: ${total} (${breakdown}).`,
  highlight: (severity, type, date) => `${severity}: ${type}, ${date}.`,
  medicalAttention: 'Requiere atención médica.',
};

export type WeeklyReport = {
  range: WeekRange;
  tasks: TasksSummary;
  medication: MedicationSummary;
  vitals: VitalAverage[];
  /** Ordenadas por gravedad y, a igual gravedad, la más reciente primero. */
  incidents: IncidentRecord[];
  summary: string[];
  hasData: boolean;
};

export type WeeklyReportInput = {
  range: WeekRange;
  taskOutcomes: TaskOutcome[];
  doses: DoseRecord[];
  readings: VitalReading[];
  incidents: IncidentRecord[];
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const SEVERITY_RANK: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const SEVERITY_ORDER: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const VITAL_ORDER = ['BLOOD_PRESSURE', 'HEART_RATE', 'OXYGEN_SATURATION', 'TEMPERATURE', 'GLUCOSE'];

// Aritmética de calendario en UTC: restar días nunca depende del cambio de hora.
export function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Medianoche local de `date`, en epoch ms. */
export function dayStart(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
}

/** Los 7 días anteriores a `today`. Hoy queda fuera. */
export function weekRange(today: string): WeekRange {
  return { from: shiftDate(today, -7), to: shiftDate(today, -1) };
}

/** Límites [inicio, fin) en epoch ms, en hora local. */
export function rangeBounds(range: WeekRange): [number, number] {
  return [dayStart(range.from), dayStart(shiftDate(range.to, 1))];
}

export function daysInRange(range: WeekRange): string[] {
  const days: string[] = [];
  for (let day = range.from; day <= range.to; day = shiftDate(day, 1)) {
    days.push(day);
  }
  return days;
}

function shortDate(epochMs: number, locale?: string): string {
  const date = new Date(epochMs);
  if (locale && !locale.toLowerCase().startsWith('es')) {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
      .format(date)
      .replace(/\.$/, '');
  }
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "26 oct – 1 nov"; `locale` is a BCP-47 tag, Spanish when omitted. */
export function formatRangeLabel(range: WeekRange, locale?: string): string {
  return `${shortDate(dayStart(range.from), locale)} – ${shortDate(dayStart(range.to), locale)}`;
}

function count<T>(values: T[], value: T): number {
  return values.filter((candidate) => candidate === value).length;
}

function percentOf(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part * 100) / total);
}

export function summarizeTasks(outcomes: TaskOutcome[]): TasksSummary {
  const completed = count(outcomes, 'COMPLETED');
  return {
    scheduled: outcomes.length,
    completed,
    skipped: count(outcomes, 'SKIPPED'),
    unrecorded: count(outcomes, 'PENDING'),
    percent: percentOf(completed, outcomes.length),
  };
}

export function summarizeMedication(doses: DoseRecord[]): MedicationSummary {
  const administered = doses.filter((dose) => dose.outcome === 'ADMINISTERED').length;
  return {
    scheduled: doses.length,
    administered,
    percent: percentOf(administered, doses.length),
    notAdministered: doses
      .filter((dose) => dose.outcome !== 'ADMINISTERED')
      .sort((a, b) => a.scheduledTime - b.scheduledTime),
  };
}

// La media de una constante solo tiene sentido dentro de la misma unidad.
function decimalsFor(type: string): number {
  return type === 'TEMPERATURE' || type === 'CUSTOM' ? 1 : 0;
}

function roundFor(type: string, value: number): number {
  const factor = 10 ** decimalsFor(type);
  return Math.round(value * factor) / factor;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function typeRank(type: string): number {
  const index = VITAL_ORDER.indexOf(type);
  return index === -1 ? VITAL_ORDER.length : index;
}

export function averageVitals(readings: VitalReading[]): VitalAverage[] {
  const groups = new Map<string, VitalReading[]>();
  for (const reading of readings) {
    const key =
      reading.type === 'CUSTOM'
        ? `CUSTOM|${reading.customVitalTypeId ?? reading.customName ?? ''}|${reading.unit}`
        : `${reading.type}|${reading.unit}`;
    groups.set(key, [...(groups.get(key) ?? []), reading]);
  }

  return [...groups.values()]
    .map((group): VitalAverage => {
      const { type, unit } = group[0];
      const secondaries = group
        .map((reading) => reading.secondary)
        .filter((value): value is number => value !== null);
      const average: VitalAverage = {
        type,
        unit,
        primary: roundFor(type, mean(group.map((reading) => reading.primary))),
        secondary: secondaries.length > 0 ? roundFor(type, mean(secondaries)) : null,
        count: group.length,
      };
      if (type === 'CUSTOM') {
        if (group[0].customVitalTypeId != null) {
          average.customVitalTypeId = group[0].customVitalTypeId;
        }
        if (group[0].customName != null) {
          average.customName = group[0].customName;
        }
      }
      return average;
    })
    .sort(
      (a, b) =>
        typeRank(a.type) - typeRank(b.type) ||
        (a.customName ?? '').localeCompare(b.customName ?? '') ||
        a.unit.localeCompare(b.unit),
    );
}

export function sortIncidents(incidents: IncidentRecord[]): IncidentRecord[] {
  return [...incidents].sort(
    (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.occurredAt - a.occurredAt,
  );
}

function summaryLines(
  tasks: TasksSummary,
  medication: MedicationSummary,
  incidents: IncidentRecord[],
  labels: WeeklyLabels,
): string[] {
  const text = labels.summary ?? SPANISH_SUMMARY_TEXT;
  const lines = [
    tasks.scheduled === 0 ? text.noTasks : text.tasks(tasks.completed, tasks.scheduled),
    medication.scheduled === 0
      ? text.noDoses
      : text.medication(medication.administered, medication.scheduled),
  ];

  if (incidents.length === 0) {
    lines.push(text.noIncidents);
    return lines;
  }

  const breakdown = SEVERITY_ORDER.map((severity) => ({
    severity,
    total: incidents.filter((incident) => incident.severity === severity).length,
  }))
    .filter((item) => item.total > 0)
    .map((item) => `${labels.severity[item.severity]} ${item.total}`)
    .join(', ');
  lines.push(text.incidents(incidents.length, breakdown));

  incidents
    .filter((incident) => incident.severity === 'CRITICAL' || incident.severity === 'HIGH')
    .forEach((incident) => {
      const highlight = text.highlight(
        labels.severity[incident.severity],
        labels.incidentType[incident.type] ?? incident.type,
        shortDate(incident.occurredAt, labels.locale),
      );
      lines.push(
        incident.requiresMedicalAttention ? `${highlight} ${text.medicalAttention}` : highlight,
      );
    });

  return lines;
}

export function buildWeeklySummaryLines(
  report: Pick<WeeklyReport, 'tasks' | 'medication' | 'incidents'>,
  labels: WeeklyLabels,
): string[] {
  return summaryLines(report.tasks, report.medication, report.incidents, labels);
}

export function buildWeeklyReport(input: WeeklyReportInput, labels: WeeklyLabels): WeeklyReport {
  const tasks = summarizeTasks(input.taskOutcomes);
  const medication = summarizeMedication(input.doses);
  const vitals = averageVitals(input.readings);
  const incidents = sortIncidents(input.incidents);

  return {
    range: input.range,
    tasks,
    medication,
    vitals,
    incidents,
    summary: summaryLines(tasks, medication, incidents, labels),
    hasData:
      tasks.scheduled > 0 || medication.scheduled > 0 || vitals.length > 0 || incidents.length > 0,
  };
}
