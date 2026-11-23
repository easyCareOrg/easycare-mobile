import { Q } from '@nozbe/watermelondb';
import type { AuthUser } from '@/api/types';
import {
  findDuplicateStartDate,
  formatDuplicateShiftMessage,
  normalizeRule,
  ruleToColumns,
  validateNotes,
  validateRule,
  type CareShiftRule,
} from '@/domain/careShifts';
import { database } from '../index';
import { newUuid } from '../ids';
import { assertLocalWriteToken, writeLocalWithToken, type LocalWriteToken } from '../localWrites';
import type { CareMembership, CareShift } from '../models';
import { fetchElderlyMemberships } from '../scope';

export type CareShiftInput = CareShiftRule & {
  caregiverId: string;
  notes: string | null;
};

function assertValidInput(input: CareShiftInput): CareShiftInput {
  const rule = normalizeRule(input);
  const ruleError = validateRule(rule);
  if (ruleError) {
    throw new Error(ruleError);
  }
  const notesError = validateNotes(input.notes);
  if (notesError) {
    throw new Error(notesError);
  }
  const caregiverId = input.caregiverId.trim();
  if (!caregiverId) {
    throw new Error('Selecciona un cuidador.');
  }
  const notes = input.notes?.trim() ? input.notes.trim() : null;
  return { ...rule, caregiverId, notes };
}

async function requireActiveCoordinator(user: AuthUser, elderlyId: string): Promise<void> {
  const memberships = await fetchElderlyMemberships(user);
  const scope = memberships.find((entry) => entry.elderlyId === elderlyId);
  if (!scope || !scope.roles.includes('FAMILY_COORDINATOR')) {
    throw new Error('Solo un coordinador activo de esta persona puede gestionar turnos.');
  }
}

async function findMembership(elderlyId: string, userId: string): Promise<CareMembership | null> {
  const rows = await database
    .get<CareMembership>('care_memberships')
    .query(Q.where('elderly_id', elderlyId), Q.where('user_id', userId))
    .fetch();
  return rows[0] ?? null;
}

/** Only for create or caregiver reassignment: destination must be an active caregiver. */
async function assertActiveCaregiverDestination(
  elderlyId: string,
  caregiverId: string,
): Promise<void> {
  const membership = await findMembership(elderlyId, caregiverId);
  if (!membership) {
    throw new Error('El cuidador no pertenece al círculo de esta persona.');
  }
  if (!membership.parsedRoles.includes('CAREGIVER')) {
    throw new Error('El destinatario debe tener el rol de cuidador.');
  }
  if (membership.status !== 'ACTIVE') {
    throw new Error('Solo se puede asignar a cuidadores activos.');
  }
}

function applyInput(record: CareShift, elderlyId: string, input: CareShiftInput): void {
  const columns = ruleToColumns(input);
  record.elderlyId = elderlyId;
  record.caregiverId = input.caregiverId;
  record.assignmentType = columns.assignmentType as CareShift['assignmentType'];
  record.startDate = columns.startDate;
  record.endDate = columns.endDate;
  record.weekDays = columns.weekDays;
  record.startTime = columns.startTime;
  record.endTime = columns.endTime;
  record.notes = input.notes;
}

function assertTokenForElderly(token: LocalWriteToken, user: AuthUser, elderlyId: string): void {
  assertLocalWriteToken(token);
  if (token.userId !== user.userId || token.elderlyId !== elderlyId) {
    throw new Error('El contexto de cuidado ha cambiado.');
  }
}

/**
 * Blocks identical caregiver+hours+occurrence-start against active local rows.
 * Runs inside database.write so concurrent device creates serialize check+save.
 */
async function assertNoDuplicateCareShift(
  elderlyId: string,
  input: CareShiftInput,
  excludeId: string | null,
): Promise<void> {
  const rows = await database
    .get<CareShift>('care_shifts')
    .query(Q.where('elderly_id', elderlyId), Q.where('caregiver_id', input.caregiverId))
    .fetch();
  const duplicateDate = findDuplicateStartDate(
    {
      id: excludeId ?? undefined,
      caregiverId: input.caregiverId,
      assignmentType: input.assignmentType,
      startDate: input.startDate,
      endDate: input.endDate,
      weekDays: input.weekDays,
      startTime: input.startTime,
      endTime: input.endTime,
    },
    rows.map(careShiftToRecordLike),
  );
  if (duplicateDate) {
    throw new Error(formatDuplicateShiftMessage(duplicateDate, input.startTime, input.endTime));
  }
}

export async function createCareShift(
  user: AuthUser,
  elderlyId: string,
  input: CareShiftInput,
  token: LocalWriteToken,
): Promise<CareShift> {
  const valid = assertValidInput(input);
  const id = newUuid();
  assertTokenForElderly(token, user, elderlyId);

  return writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, elderlyId);
    await assertActiveCaregiverDestination(elderlyId, valid.caregiverId);
    // Re-check after awaits: person/account may have switched while permissions ran.
    assertTokenForElderly(token, user, elderlyId);
    await assertNoDuplicateCareShift(elderlyId, valid, null);
    assertTokenForElderly(token, user, elderlyId);

    const record = database.get<CareShift>('care_shifts').prepareCreate((row) => {
      row._raw.id = id;
      applyInput(row, elderlyId, valid);
    });
    await database.batch(record);
    return record;
  });
}

export async function updateCareShift(
  user: AuthUser,
  shift: CareShift,
  input: CareShiftInput,
  token: LocalWriteToken,
): Promise<void> {
  const valid = assertValidInput(input);
  assertTokenForElderly(token, user, shift.elderlyId);

  await writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, shift.elderlyId);
    const caregiverChanged = valid.caregiverId !== shift.caregiverId;
    if (caregiverChanged) {
      await assertActiveCaregiverDestination(shift.elderlyId, valid.caregiverId);
    }
    assertTokenForElderly(token, user, shift.elderlyId);
    await assertNoDuplicateCareShift(shift.elderlyId, valid, shift.id);
    assertTokenForElderly(token, user, shift.elderlyId);

    await database.batch(
      shift.prepareUpdate((record) => {
        applyInput(record, shift.elderlyId, valid);
      }),
    );
  });
}

export async function deleteCareShift(
  user: AuthUser,
  shift: CareShift,
  token: LocalWriteToken,
): Promise<void> {
  assertTokenForElderly(token, user, shift.elderlyId);

  await writeLocalWithToken(token, async () => {
    await requireActiveCoordinator(user, shift.elderlyId);
    assertTokenForElderly(token, user, shift.elderlyId);
    await database.batch(shift.prepareMarkAsDeleted());
  });
}

export function careShiftToRecordLike(shift: CareShift) {
  return {
    id: shift.id,
    caregiverId: shift.caregiverId,
    ...shift.rule,
  };
}
