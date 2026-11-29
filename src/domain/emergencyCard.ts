import type { SyncSnapshot } from '@/sync/SyncManager';
import { CareMembership } from '@/database/models/CareMembership';
import { INCIDENT_TYPES, VITAL_SIGN_TYPES } from '@/components/screens/logbook/types';
import { getAppLanguage, t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { scheduledTimesOn } from './emar';
import { formatVitalUnit } from './logbook';
import { formatDoseText } from './medication';
import { parseList } from './textList';

/**
 * Read-only emergency card of the active elderly person. Built only from local data
 * (WatermelonDB) so it works without a connection.
 *
 * It only repeats what users entered: it never computes alerts, drug interactions or
 * assessments of vital signs (the app is an administrative tool, not a medical device).
 */

/** "No indicado" in the active language. */
export function notProvided(): string {
  return t('emergencyCard:notProvided');
}

/** Snapshot taken when the module loads; render-time code must call `notProvided()`. */
export const NOT_PROVIDED = notProvided();

export type EmergencyElderlyInput = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  bloodType: string | null;
  allergies: string | null;
  sipNumber: string | null;
  pathologies: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
};

export type EmergencyMembershipInput = {
  elderlyId: string;
  userId: string;
  roles: string | null;
  status: string;
};

export type EmergencyUserInput = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
};

export type EmergencyFamilyContactsInput = {
  memberships: readonly EmergencyMembershipInput[];
  users: readonly EmergencyUserInput[];
  /** The user looking at the card; never listed as a contact. */
  viewerUserId: string | null;
};

export type EmergencyPrescriptionInput = {
  id: string;
  medicationId: string;
  doseAmount: number;
  doseUnit: string;
  frequencyHours: number;
  /** "HH:mm" or "HH:mm:ss" */
  intakeTime: string;
  /** "yyyy-MM-dd" */
  startDate: string;
  /** "yyyy-MM-dd", inclusive; null = no end. */
  endDate: string | null;
};

export type EmergencyMedicationInput = {
  id: string;
  name: string | null;
  /** PILL | LIQUID | INJECTION | DROPS */
  format: string | null;
};

export type EmergencyVitalSignInput = {
  id: string;
  caregiverId: string;
  type: string;
  valuePrimary: number;
  valueSecondary: number | null;
  unit: string | null;
  /** epoch ms */
  measuredAt: number;
};

export type EmergencyIncidentInput = {
  id: string;
  caregiverId: string;
  type: string;
  description: string | null;
  /** epoch ms */
  occurredAt: number;
};

export type EmergencyLogbookInput = {
  vitalSigns: readonly EmergencyVitalSignInput[];
  incidents: readonly EmergencyIncidentInput[];
  /** Users that may have authored the records (to show their names). */
  users: readonly EmergencyUserInput[];
};

export type EmergencyCardInput = {
  elderly: EmergencyElderlyInput | null;
  familyContacts: EmergencyFamilyContactsInput;
  medication: {
    prescriptions: readonly EmergencyPrescriptionInput[];
    medications: readonly EmergencyMedicationInput[];
  };
  logbook: EmergencyLogbookInput;
  /** Device time of the last successful sync (persisted by SyncManager), or null if never. */
  lastSyncedAt: number | null;
  connection: SyncSnapshot['connection'];
  now: Date;
};

/** A displayable value: `provided: false` means `text` is the "No indicado" placeholder. */
export type CardText = { text: string; provided: boolean };

export type EmergencyPhone = CardText & {
  /** `tel:` URI for the dialer, or null when there is no callable number. */
  telUri: string | null;
};

export type EmergencyContact = {
  key: string;
  name: CardText;
  phone: EmergencyPhone;
};

export type EmergencyMedicationItem = {
  key: string;
  name: CardText;
  /** "PILL" | "LIQUID" | "INJECTION" | "DROPS" | null, to pick an icon. */
  format: string | null;
  /** "10 mg · Vía oral · 1 vez al día (08:30)" */
  detail: string;
};

export type EmergencyLogKind = 'VITAL_SIGN' | 'INCIDENT';

export type EmergencyLogItem = {
  key: string;
  kind: EmergencyLogKind;
  /** "CONSTANTE" | "INCIDENCIA" */
  kindLabel: string;
  /** epoch ms */
  at: number;
  /** "17:14" */
  timeLabel: string;
  /** "Hoy" | "Ayer" */
  dayLabel: string;
  /** "Saturación O₂: 97 %" or the incident description as written. */
  text: string;
  author: string;
};

export type EmergencyCardNotDownloaded = {
  kind: 'not_downloaded';
  offline: boolean;
};

export type EmergencyCardReady = {
  kind: 'ready';
  offline: boolean;
  /** Null when the data is on the device but no sync time was stored for it. */
  lastSyncedAt: number | null;
  /** "hoy a las 17:44", "ayer a las 09:05" or "03/11/2026 a las 21:30"; null when unknown. */
  lastSyncedLabel: string | null;
  fullName: string;
  initials: string;
  age: CardText;
  bloodType: CardText;
  sipNumber: CardText;
  /** Never empty: a single placeholder item when nothing is recorded. */
  allergies: CardText[];
  /** Never empty: a single placeholder item when nothing is recorded. */
  pathologies: CardText[];
  doctor: { name: CardText; phone: EmergencyPhone };
  /** Never empty: a single placeholder contact when there is nobody to call. */
  familyContacts: EmergencyContact[];
  /** Prescriptions with a dose due in the last 24 h, by name. Empty when there are none. */
  medication: EmergencyMedicationItem[];
  /** Vital signs and incidents of the last 24 h, newest first. Empty when there are none. */
  last24h: EmergencyLogItem[];
};

export type EmergencyCard = EmergencyCardNotDownloaded | EmergencyCardReady;

const missing = (): CardText => ({ text: notProvided(), provided: false });

function text(raw: string | null | undefined): CardText {
  const value = raw?.trim();
  return value ? { text: value, provided: true } : missing();
}

function listBlock(raw: string | null | undefined): CardText[] {
  const items = parseList(raw);
  return items.length > 0 ? items.map((item) => ({ text: item, provided: true })) : [missing()];
}

/** Keeps a leading `+` and digits only; null when nothing callable remains. */
export function toTelUri(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  const plus = trimmed.startsWith('+') ? '+' : '';
  const rest = trimmed.slice(plus.length).replace(/[\s\-.()/]/g, '');
  if (!/^\d{3,15}$/.test(rest)) return null;
  return `tel:${plus}${rest}`;
}

function phone(raw: string | null | undefined): EmergencyPhone {
  return { ...text(raw), telUri: toTelUri(raw) };
}

export function ageFromBirthDate(birthDate: string | null | undefined, now: Date): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day ||
    birth > now
  ) {
    return null;
  }
  const birthdayPending =
    now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day);
  return now.getFullYear() - year - (birthdayPending ? 1 : 0);
}

const pad = (value: number) => String(value).padStart(2, '0');

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** 24 h, dd/MM/yyyy, device local time. */
export function formatLastSynced(syncedAt: number, now: Date): string {
  const date = new Date(syncedAt);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (sameDay(date, now)) return t('emergencyCard:lastSynced.today', { time });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) return t('emergencyCard:lastSynced.yesterday', { time });
  return t('emergencyCard:lastSynced.date', {
    date: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`,
    time,
  });
}

function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';
}

/**
 * Active FAMILY_COORDINATOR members of this elderly person, excluding the viewer.
 * No kinship is stored, so none is shown.
 */
export function selectFamilyContacts(
  elderlyId: string,
  { memberships, users, viewerUserId }: EmergencyFamilyContactsInput,
): EmergencyContact[] {
  const usersById = new Map(users.map((user) => [user.id, user]));
  const seen = new Set<string>();
  const contacts: EmergencyContact[] = [];
  for (const membership of memberships) {
    if (
      membership.elderlyId !== elderlyId ||
      membership.status !== 'ACTIVE' ||
      membership.userId === viewerUserId ||
      seen.has(membership.userId) ||
      !CareMembership.parseRoles(membership.roles).includes('FAMILY_COORDINATOR')
    ) {
      continue;
    }
    seen.add(membership.userId);
    const user = usersById.get(membership.userId);
    const name = `${user?.firstName?.trim() ?? ''} ${user?.lastName?.trim() ?? ''}`.trim();
    contacts.push({ key: membership.userId, name: text(name), phone: phone(user?.phone) });
  }
  return contacts.sort((a, b) => a.name.text.localeCompare(b.name.text, getDateBcp47Tag()));
}

export const LAST_HOURS = 24;
const WINDOW_MS = LAST_HOURS * 60 * 60 * 1000;
/** Records stamped slightly ahead of this device's clock (another phone) still count as recent. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const MAX_LISTED_INTAKES = 4;

/** Route as far as the stored format tells it; never guessed for injections or drops. */
export const ROUTE_LABELS: Readonly<Record<string, string>> = {
  get PILL() {
    return t('emergencyCard:routes.oral');
  },
  get LIQUID() {
    return t('emergencyCard:routes.oral');
  },
  get INJECTION() {
    return t('emergencyCard:routes.injection');
  },
  get DROPS() {
    return t('emergencyCard:routes.drops');
  },
};

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function clockTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function joinList(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? '')
    : t('emergencyCard:frequency.listJoin', {
        items: items.slice(0, -1).join(', '),
        last: items[items.length - 1],
      });
}

/** "1 vez al día (08:30)", "2 veces al día (09:00 y 21:00)", "Cada 48 h (08:00)", "Cada 3 h desde las 08:00". */
export function formatFrequency(frequencyHours: number, intakeTime: string): string {
  const [hours, minutes] = intakeTime.split(':').map(Number);
  const first = Number.isNaN(hours) || Number.isNaN(minutes) ? null : hours * 60 + minutes;
  const firstLabel = first === null ? '' : `${pad(hours)}:${pad(minutes)}`;
  if (!(frequencyHours > 0)) return firstLabel;

  const perDay = 24 / frequencyHours;
  if (Number.isInteger(perDay) && perDay <= MAX_LISTED_INTAKES) {
    const label = t('emergencyCard:frequency.timesPerDay', { count: perDay });
    if (first === null) return label;
    const times = Array.from(
      { length: perDay },
      (_, step) => (first + step * frequencyHours * 60) % (24 * 60),
    )
      .sort((a, b) => a - b)
      .map((total) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`);
    return `${label} (${joinList(times)})`;
  }
  if (first === null) {
    return t('emergencyCard:frequency.everyHours', { hours: frequencyHours });
  }
  return frequencyHours > 24
    ? t('emergencyCard:frequency.everyHoursAt', { hours: frequencyHours, time: firstLabel })
    : t('emergencyCard:frequency.everyHoursFrom', { hours: frequencyHours, time: firstLabel });
}

/**
 * Prescriptions with at least one dose scheduled in the last 24 h (`[now - 24 h, now]`), whether
 * or not the dose was recorded. Finished, not yet started and deleted prescriptions never have one,
 * and neither does a 48 h prescription on its day off.
 */
export function selectRecentMedication(
  prescriptions: readonly EmergencyPrescriptionInput[],
  medications: readonly EmergencyMedicationInput[],
  now: Date,
): EmergencyMedicationItem[] {
  const medicationsById = new Map(medications.map((medication) => [medication.id, medication]));
  const until = now.getTime();
  const since = until - WINDOW_MS;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const days = [isoDate(yesterday), isoDate(now)];

  const items: EmergencyMedicationItem[] = [];
  for (const prescription of prescriptions) {
    const due = days.some((day) =>
      scheduledTimesOn(prescription, day).some((time) => time >= since && time <= until),
    );
    if (!due) continue;

    const medication = medicationsById.get(prescription.medicationId);
    const route = medication?.format ? ROUTE_LABELS[medication.format] : undefined;
    const detail = [
      formatDoseText(prescription.doseAmount, prescription.doseUnit),
      route,
      formatFrequency(prescription.frequencyHours, prescription.intakeTime),
    ]
      .filter(Boolean)
      .join(' · ');
    items.push({
      key: prescription.id,
      name: text(medication?.name),
      format: medication?.format ?? null,
      detail,
    });
  }
  return items.sort(
    (a, b) =>
      a.name.text.localeCompare(b.name.text, getDateBcp47Tag()) || a.key.localeCompare(b.key),
  );
}

function formatNumber(value: number): string {
  return getAppLanguage() === 'en' ? String(value) : String(value).replace('.', ',');
}

function authorName(caregiverId: string, usersById: Map<string, EmergencyUserInput>): string {
  const user = usersById.get(caregiverId);
  const name = `${user?.firstName?.trim() ?? ''} ${user?.lastName?.trim() ?? ''}`.trim();
  return name || t('emergencyCard:caregiverFallback');
}

function dayLabel(at: Date, now: Date): string {
  if (sameDay(at, now)) return t('emergencyCard:days.today');
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(at, yesterday)) return t('emergencyCard:days.yesterday');
  return `${pad(at.getDate())}/${pad(at.getMonth() + 1)}`;
}

/**
 * Vital signs and incidents recorded in the last 24 h (`now - 24 h` included), newest first.
 * Values are shown exactly as entered, with no assessment.
 */
export function selectLast24h(
  { vitalSigns, incidents, users }: EmergencyLogbookInput,
  now: Date,
): EmergencyLogItem[] {
  const usersById = new Map(users.map((user) => [user.id, user]));
  const since = now.getTime() - WINDOW_MS;
  const until = now.getTime() + CLOCK_SKEW_MS;
  const inWindow = (at: number) => Number.isFinite(at) && at >= since && at <= until;

  const item = (
    kind: EmergencyLogKind,
    id: string,
    at: number,
    caregiverId: string,
    entryText: string,
  ): EmergencyLogItem => {
    const date = new Date(at);
    return {
      key: `${kind}:${id}`,
      kind,
      kindLabel:
        kind === 'VITAL_SIGN'
          ? t('emergencyCard:logKind.vitalSign')
          : t('emergencyCard:logKind.incident'),
      at,
      timeLabel: clockTime(date),
      dayLabel: dayLabel(date, now),
      text: entryText,
      author: authorName(caregiverId, usersById),
    };
  };

  const items: EmergencyLogItem[] = [];
  for (const vital of vitalSigns) {
    if (!inWindow(vital.measuredAt)) continue;
    const typeDef = VITAL_SIGN_TYPES.find((type) => type.key === vital.type);
    const value =
      typeDef?.isDual && vital.valueSecondary != null
        ? `${formatNumber(vital.valuePrimary)}/${formatNumber(vital.valueSecondary)}`
        : formatNumber(vital.valuePrimary);
    const unit = formatVitalUnit(vital.unit?.trim() || typeDef?.unit || '');
    const label = typeDef?.label ?? vital.type;
    items.push(
      item(
        'VITAL_SIGN',
        vital.id,
        vital.measuredAt,
        vital.caregiverId,
        `${label}: ${value}${unit ? ` ${unit}` : ''}`,
      ),
    );
  }
  for (const incident of incidents) {
    if (!inWindow(incident.occurredAt)) continue;
    const description = incident.description?.trim();
    const fallback =
      INCIDENT_TYPES.find((type) => type.key === incident.type)?.label ?? notProvided();
    items.push(
      item(
        'INCIDENT',
        incident.id,
        incident.occurredAt,
        incident.caregiverId,
        description || fallback,
      ),
    );
  }
  return items.sort((a, b) => b.at - a.at || a.key.localeCompare(b.key));
}

export function buildEmergencyCard({
  elderly,
  familyContacts,
  medication,
  logbook,
  lastSyncedAt,
  connection,
  now,
}: EmergencyCardInput): EmergencyCard {
  const offline = connection === 'offline' || connection === 'unavailable';

  // Only a missing row means "not downloaded". A row without a stored sync time (e.g. data
  // downloaded before the time was persisted) is still shown, with the time marked unavailable.
  if (!elderly) {
    return { kind: 'not_downloaded', offline };
  }

  const firstName = elderly.firstName?.trim() ?? '';
  const lastName = elderly.lastName?.trim() ?? '';
  const age = ageFromBirthDate(elderly.birthDate, now);
  const contacts = selectFamilyContacts(elderly.id, familyContacts);

  return {
    kind: 'ready',
    offline,
    lastSyncedAt,
    lastSyncedLabel: lastSyncedAt === null ? null : formatLastSynced(lastSyncedAt, now),
    fullName: `${firstName} ${lastName}`.trim() || notProvided(),
    initials: initialsOf(firstName, lastName),
    age:
      age === null ? missing() : { text: t('emergencyCard:age', { count: age }), provided: true },
    bloodType: text(elderly.bloodType),
    sipNumber: text(elderly.sipNumber),
    allergies: listBlock(elderly.allergies),
    pathologies: listBlock(elderly.pathologies),
    doctor: { name: text(elderly.doctorName), phone: phone(elderly.doctorPhone) },
    familyContacts:
      contacts.length > 0
        ? contacts
        : [{ key: 'none', name: missing(), phone: { ...missing(), telUri: null } }],
    medication: selectRecentMedication(medication.prescriptions, medication.medications, now),
    last24h: selectLast24h(logbook, now),
  };
}
