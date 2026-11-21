/**
 * Visit calendar rules: external medical appointments and home visits by professionals.
 * Pure functions (no database, no React) so the form, the repository and the tests share them.
 *
 * Storage format (same as the backend):
 * - `visitDate` "yyyy-MM-dd" civil date; `startTime` / `endTime` "HH:mm", end strictly after start.
 * - `modality` HOME | EXTERNAL; HOME always stores HOME_LOCATION as its address.
 * - Optional text fields are stored as null when blank and shown as NOT_INDICATED.
 */

export type VisitModality = 'HOME' | 'EXTERNAL';

export const HOME_LOCATION = 'Domicilio habitual';
export const NOT_INDICATED = 'No indicado';

export const TITLE_MAX_LENGTH = 200;
export const PROFESSIONAL_MAX_LENGTH = 200;
export const LOCATION_MAX_LENGTH = 300;
export const NOTES_MAX_LENGTH = 2000;

export const MODALITY_LABELS: Record<VisitModality, string> = {
  HOME: 'En el domicilio',
  EXTERNAL: 'Externa',
};

/** Fields edited in the visit form. */
export type VisitInput = {
  title: string;
  professional: string | null;
  modality: VisitModality;
  visitDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  attendeeId: string;
  notes: string | null;
};

/** Minimal shape of a stored visit used by the rules below. */
export type VisitLike = {
  id: string;
  title: string;
  visitDate: string;
  startTime: string;
  endTime: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const MONTHS_SHORT = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
];
const WEEKDAYS_SHORT = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function isVisitModality(value: unknown): value is VisitModality {
  return value === 'HOME' || value === 'EXTERNAL';
}

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

/** Trims text, turns blanks into null and fixes the address of home visits. */
export function normalizeVisitInput(input: VisitInput): VisitInput {
  return {
    title: input.title.trim(),
    professional: blankToNull(input.professional),
    modality: input.modality,
    visitDate: input.visitDate.trim(),
    startTime: input.startTime.trim(),
    endTime: input.endTime.trim(),
    location: input.modality === 'HOME' ? HOME_LOCATION : blankToNull(input.location),
    attendeeId: input.attendeeId.trim(),
    notes: blankToNull(input.notes),
  };
}

/**
 * Same checks as the backend plus "not in the past". `originalDate` is the stored date when
 * editing (null when creating): an existing visit keeps its date even if it is already past.
 * Returns the first error message, or null when valid.
 */
export function validateVisitInput(
  raw: VisitInput,
  options: { today: string; originalDate?: string | null },
): string | null {
  const input = normalizeVisitInput(raw);
  if (!input.title) {
    return 'El título o motivo es obligatorio.';
  }
  if (input.title.length > TITLE_MAX_LENGTH) {
    return `El título no puede superar ${TITLE_MAX_LENGTH} caracteres.`;
  }
  if (input.professional && input.professional.length > PROFESSIONAL_MAX_LENGTH) {
    return `El profesional no puede superar ${PROFESSIONAL_MAX_LENGTH} caracteres.`;
  }
  if (!isVisitModality(input.modality)) {
    return 'Selecciona la modalidad de la visita.';
  }
  if (!isIsoDate(input.visitDate)) {
    return 'Selecciona una fecha válida.';
  }
  const dateChanged = options.originalDate == null || options.originalDate !== input.visitDate;
  if (dateChanged && input.visitDate < options.today) {
    return 'La fecha de la visita no puede ser anterior a hoy.';
  }
  if (!HH_MM.test(input.startTime) || !HH_MM.test(input.endTime)) {
    return 'Indica la hora de inicio y la de fin.';
  }
  if (minutes(input.endTime) <= minutes(input.startTime)) {
    return 'La hora de fin debe ser posterior a la de inicio.';
  }
  if (input.modality === 'EXTERNAL' && !input.location) {
    return 'El lugar o dirección es obligatorio en las visitas externas.';
  }
  if (input.location && input.location.length > LOCATION_MAX_LENGTH) {
    return `El lugar no puede superar ${LOCATION_MAX_LENGTH} caracteres.`;
  }
  if (!input.attendeeId) {
    return 'Selecciona la persona encargada.';
  }
  if (input.notes && input.notes.length > NOTES_MAX_LENGTH) {
    return `Las notas no pueden superar ${NOTES_MAX_LENGTH} caracteres.`;
  }
  return null;
}

/** Visits on the same day whose time range intersects the draft's (touching ends do not). */
export function findOverlappingVisits<T extends VisitLike>(
  draft: Pick<VisitInput, 'visitDate' | 'startTime' | 'endTime'>,
  existing: readonly T[],
  excludeId: string | null,
): T[] {
  if (!HH_MM.test(draft.startTime) || !HH_MM.test(draft.endTime)) {
    return [];
  }
  const start = minutes(draft.startTime);
  const end = minutes(draft.endTime);
  if (end <= start) {
    return [];
  }
  return sortVisits(
    existing.filter(
      (visit) =>
        visit.id !== excludeId &&
        visit.visitDate === draft.visitDate &&
        start < minutes(visit.endTime) &&
        minutes(visit.startTime) < end,
    ),
  );
}

/** «La visita se solapa en horario con "Revisión Cardiología (10:00 - 11:30)".» */
export function formatOverlapWarning(overlaps: readonly VisitLike[]): string | null {
  if (overlaps.length === 0) {
    return null;
  }
  const names = overlaps
    .map((visit) => `"${visit.title} (${visit.startTime} - ${visit.endTime})"`)
    .join(', ');
  return `La visita se solapa en horario con ${names}.`;
}

/** Chronological order: date, start time, end time, then title. */
export function sortVisits<T extends VisitLike>(visits: readonly T[]): T[] {
  return [...visits].sort(
    (a, b) =>
      a.visitDate.localeCompare(b.visitDate) ||
      a.startTime.localeCompare(b.startTime) ||
      a.endTime.localeCompare(b.endTime) ||
      a.title.localeCompare(b.title, 'es'),
  );
}

/** Upcoming visits only: later days, or today's visits that have not finished yet. */
export function upcomingVisits<T extends VisitLike>(
  visits: readonly T[],
  today: string,
  nowTime: string,
): T[] {
  return sortVisits(
    visits.filter(
      (visit) => visit.visitDate > today || (visit.visitDate === today && visit.endTime > nowTime),
    ),
  );
}

/** Role shown next to the attendee: family takes precedence when a member has both roles. */
export function attendeeRoleLabel(roles: readonly string[]): string | null {
  if (roles.includes('FAMILY_COORDINATOR')) {
    return 'Familiar';
  }
  if (roles.includes('CAREGIVER')) {
    return 'Cuidador';
  }
  return null;
}

/** "Ana Pérez · Cuidador", or NOT_INDICATED when the member is unknown on this device. */
export function formatAttendee(
  member: { fullName: string; roles: readonly string[] } | null | undefined,
): string {
  if (!member) {
    return NOT_INDICATED;
  }
  const role = attendeeRoleLabel(member.roles);
  return role ? `${member.fullName} · ${role}` : member.fullName;
}

export type MembershipLike = {
  elderlyId: string;
  userId: string;
  status: string;
  roles: readonly string[];
};

export type PendingVisitRef = { id: string; elderlyId: string; attendeeId: string };

/**
 * Pending visits whose attendee is not an active member of that elderly's circle any more
 * (revoked or deactivated before the visit reached the server). The backend would reject them
 * and block the whole push, so sync holds them locally until the coordinator picks someone else.
 * Same rule as the backend: only attendees with membership rows for that elderly are judged;
 * one without rows falls back to the legacy tables on the server, so it is never held here.
 */
export function findVisitsWithInactiveAttendee(
  visits: readonly PendingVisitRef[],
  memberships: readonly MembershipLike[],
): string[] {
  const known = new Set(memberships.map((m) => `${m.elderlyId}|${m.userId}`));
  const active = new Set(
    memberships
      .filter((m) => m.status === 'ACTIVE' && m.roles.length > 0)
      .map((m) => `${m.elderlyId}|${m.userId}`),
  );
  return visits
    .filter(
      (visit) =>
        known.has(`${visit.elderlyId}|${visit.attendeeId}`) &&
        !active.has(`${visit.elderlyId}|${visit.attendeeId}`),
    )
    .map((visit) => visit.id);
}

export const ATTENDEE_REVIEW_MESSAGE = 'Revisar: la persona encargada ya no está en el círculo';

/** "HH:mm" for a Date in local time. */
export function timeOfDay(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function displayOrNotIndicated(value: string | null | undefined): string {
  return blankToNull(value) ?? NOT_INDICATED;
}

export function formatModality(modality: string): string {
  return isVisitModality(modality) ? MODALITY_LABELS[modality] : NOT_INDICATED;
}

export function formatVisitTimeRange(startTime: string, endTime: string): string {
  return `${startTime} – ${endTime}`;
}

function parseIsoDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Date block of the visit card: { month: 'NOV', day: '4', weekday: 'MIÉ' }. */
export function formatVisitDateBlock(date: string): {
  month: string;
  day: string;
  weekday: string;
} {
  const parsed = parseIsoDate(date);
  return {
    month: MONTHS_SHORT[parsed.getMonth()],
    day: String(parsed.getDate()),
    weekday: WEEKDAYS_SHORT[parsed.getDay()],
  };
}

/** "miércoles, 4 de noviembre" (adds the year when it is not the current one). */
export function formatVisitLongDate(date: string, today: string): string {
  const parsed = parseIsoDate(date);
  const base = `${WEEKDAYS_LONG[parsed.getDay()]}, ${parsed.getDate()} de ${MONTHS_LONG[parsed.getMonth()]}`;
  return date.slice(0, 4) === today.slice(0, 4) ? base : `${base} de ${date.slice(0, 4)}`;
}

/** "Hoy, 09:42" / "Ayer, 21:10" / "4 nov, 09:42". */
export function formatLastUpdate(syncedAt: number, now: Date = new Date()): string {
  const synced = new Date(syncedAt);
  const time = timeOfDay(synced);
  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(synced)) / 86_400_000);
  if (diffDays === 0) {
    return `Hoy, ${time}`;
  }
  if (diffDays === 1) {
    return `Ayer, ${time}`;
  }
  return `${synced.getDate()} ${MONTHS_SHORT[synced.getMonth()].toLowerCase()}, ${time}`;
}
