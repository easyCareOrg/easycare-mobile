import type { SyncSnapshot } from '@/sync/SyncManager';
import { CareMembership } from '@/database/models/CareMembership';
import { parseList } from './textList';

/**
 * Read-only emergency card of the active elderly person. Built only from local data
 * (WatermelonDB) so it works without a connection. It deliberately excludes medication
 * and the logbook.
 */

export const NOT_PROVIDED = 'No indicado';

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

export type EmergencyCardInput = {
  elderly: EmergencyElderlyInput | null;
  familyContacts: EmergencyFamilyContactsInput;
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
};

export type EmergencyCard = EmergencyCardNotDownloaded | EmergencyCardReady;

const missing = (): CardText => ({ text: NOT_PROVIDED, provided: false });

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

/** Spanish, 24 h, device local time. */
export function formatLastSynced(syncedAt: number, now: Date): string {
  const date = new Date(syncedAt);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (sameDay(date, now)) return `hoy a las ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) return `ayer a las ${time}`;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} a las ${time}`;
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
  return contacts.sort((a, b) => a.name.text.localeCompare(b.name.text, 'es'));
}

export function buildEmergencyCard({
  elderly,
  familyContacts,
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
    fullName: `${firstName} ${lastName}`.trim() || NOT_PROVIDED,
    initials: initialsOf(firstName, lastName),
    age:
      age === null ? missing() : { text: `${age} ${age === 1 ? 'año' : 'años'}`, provided: true },
    bloodType: text(elderly.bloodType),
    sipNumber: text(elderly.sipNumber),
    allergies: listBlock(elderly.allergies),
    pathologies: listBlock(elderly.pathologies),
    doctor: { name: text(elderly.doctorName), phone: phone(elderly.doctorPhone) },
    familyContacts:
      contacts.length > 0
        ? contacts
        : [{ key: 'none', name: missing(), phone: { ...missing(), telUri: null } }],
  };
}
