import { Q } from '@nozbe/watermelondb';
import type { AuthUser } from '@/api/types';
import { todayIso } from '@/domain/recurrence';
import { normalizeVisitInput, validateVisitInput, type VisitInput } from '@/domain/visits';
import { database } from '../index';
import { newUuid } from '../ids';
import { assertLocalWriteToken, writeLocalWithToken, type LocalWriteToken } from '../localWrites';
import type { CareMembership, CaregiverAssignment, Elderly, Visit } from '../models';
import { fetchElderlyMemberships } from '../scope';

// Offline-first: every write goes to WatermelonDB only. The record stays
// "Pendiente de sincronizar" (_status created/updated/deleted) until the next push.

function assertValid(input: VisitInput, originalDate: string | null, today: string): VisitInput {
  const error = validateVisitInput(input, { today, originalDate });
  if (error) {
    throw new Error(error);
  }
  return normalizeVisitInput(input);
}

function assertTokenForElderly(token: LocalWriteToken, user: AuthUser, elderlyId: string): void {
  assertLocalWriteToken(token);
  if (token.userId !== user.userId || token.elderlyId !== elderlyId) {
    throw new Error('El contexto de cuidado ha cambiado.');
  }
}

async function requireActiveCoordinator(user: AuthUser, elderlyId: string): Promise<void> {
  const memberships = await fetchElderlyMemberships(user);
  const scope = memberships.find((entry) => entry.elderlyId === elderlyId);
  if (!scope || !scope.roles.includes('FAMILY_COORDINATOR')) {
    throw new Error('Solo un coordinador activo de esta persona puede gestionar visitas.');
  }
}

/**
 * The attendee must be an active member (family or caregiver) of the same circle. Same rule as
 * the backend: membership rows decide when they exist; otherwise the legacy tables do.
 */
async function assertActiveMember(elderlyId: string, userId: string): Promise<void> {
  const rows = await database
    .get<CareMembership>('care_memberships')
    .query(Q.where('elderly_id', elderlyId), Q.where('user_id', userId))
    .fetch();
  let active = rows.some((row) => row.status === 'ACTIVE' && row.parsedRoles.length > 0);
  if (rows.length === 0) {
    const [elderly] = await database
      .get<Elderly>('elderlies')
      .query(Q.where('id', elderlyId))
      .fetch();
    const assignments = await database
      .get<CaregiverAssignment>('caregiver_assignments')
      .query(
        Q.where('elderly_id', elderlyId),
        Q.where('caregiver_id', userId),
        Q.where('status', 'ACTIVE'),
      )
      .fetchCount();
    active = elderly?.familyCoordinatorId === userId || assignments > 0;
  }
  if (!active) {
    throw new Error('La persona encargada debe ser un miembro activo del círculo.');
  }
}

function applyInput(record: Visit, elderlyId: string, input: VisitInput): void {
  record.elderlyId = elderlyId;
  record.title = input.title;
  record.professional = input.professional;
  record.modality = input.modality;
  record.visitDate = input.visitDate;
  record.startTime = input.startTime;
  record.endTime = input.endTime;
  record.location = input.location ?? '';
  record.attendeeId = input.attendeeId;
  record.notes = input.notes;
}

export async function createVisit(
  user: AuthUser,
  elderlyId: string,
  input: VisitInput,
  token: LocalWriteToken,
  today: string = todayIso(),
): Promise<Visit> {
  const valid = assertValid(input, null, today);
  const id = newUuid();
  assertTokenForElderly(token, user, elderlyId);

  return writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, elderlyId);
    await assertActiveMember(elderlyId, valid.attendeeId);
    // Re-check after awaits: person/account may have switched while permissions ran.
    assertTokenForElderly(token, user, elderlyId);

    const record = database.get<Visit>('visits').prepareCreate((row) => {
      row._raw.id = id;
      applyInput(row, elderlyId, valid);
    });
    await database.batch(record);
    return record;
  });
}

export async function updateVisit(
  user: AuthUser,
  visit: Visit,
  input: VisitInput,
  token: LocalWriteToken,
  today: string = todayIso(),
): Promise<void> {
  const valid = assertValid(input, visit.visitDate, today);
  assertTokenForElderly(token, user, visit.elderlyId);

  await writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, visit.elderlyId);
    // Always re-checked (same rule as the backend): an edit cannot keep an inactive attendee.
    await assertActiveMember(visit.elderlyId, valid.attendeeId);
    assertTokenForElderly(token, user, visit.elderlyId);
    await database.batch(
      visit.prepareUpdate((record) => {
        applyInput(record, visit.elderlyId, valid);
      }),
    );
  });
}

export async function deleteVisit(
  user: AuthUser,
  visit: Visit,
  token: LocalWriteToken,
): Promise<void> {
  assertTokenForElderly(token, user, visit.elderlyId);

  await writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, visit.elderlyId);
    assertTokenForElderly(token, user, visit.elderlyId);
    await database.batch(visit.prepareMarkAsDeleted());
  });
}

/** True while the record has local changes the server has not received yet. */
export function isVisitPendingSync(visit: Visit): boolean {
  return visit._raw._status !== 'synced';
}
