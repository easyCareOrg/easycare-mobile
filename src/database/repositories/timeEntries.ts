import { Q } from '@nozbe/watermelondb';
import type { AuthUser } from '@/api/types';
import {
  isOverdueOpenEntry,
  validateCorrectionInput,
  type TimeEntryStatus,
  type TimeEntryView,
} from '@/domain/timeEntries';
import { t } from '@/i18n/core';
import { database } from '../index';
import { newUuid } from '../ids';
import {
  getLocalWriteGeneration,
  writeLocal,
  writeLocalWithToken,
  type LocalWriteToken,
} from '../localWrites';
import type { TimeEntry } from '../models';
import { fetchElderlyMemberships } from '../scope';

const collection = () => database.get<TimeEntry>('time_entries');

export function toTimeEntryView(record: TimeEntry): TimeEntryView {
  return {
    id: record.id,
    elderlyId: record.elderlyId,
    caregiverId: record.caregiverId,
    clockInAt: record.clockInAt,
    clockOutAt: record.clockOutAt ?? null,
    status: record.status as TimeEntryStatus,
    correctionReason: record.correctionReason ?? null,
    correctedAt: record.correctedAt ?? null,
    isPendingSync: record._raw._status !== 'synced',
  };
}

async function requireActiveCaregiverRole(user: AuthUser, elderlyId: string): Promise<void> {
  const memberships = await fetchElderlyMemberships(user);
  const scope = memberships.find((entry) => entry.elderlyId === elderlyId);
  if (!scope || !scope.roles.includes('CAREGIVER')) {
    throw new Error(t('timeEntries:errors.caregiverRoleRequired'));
  }
}

async function assertNoOpenEntryForCaregiver(userId: string): Promise<void> {
  const openRows = await collection()
    .query(Q.where('caregiver_id', userId), Q.where('status', 'OPEN'))
    .fetch();
  if (openRows.length > 0) {
    throw new Error(t('timeEntries:errors.alreadyOpen'));
  }
}

function runSessionSafeWrite<T>(
  token: LocalWriteToken | null,
  elderlyId: string,
  expectedSessionGen: number,
  work: () => Promise<T>,
): Promise<T> {
  if (token && token.elderlyId === elderlyId) {
    return writeLocalWithToken(token, work);
  }
  return writeLocal(async () => {
    if (getLocalWriteGeneration() !== expectedSessionGen) {
      throw new Error(t('errors:localWrite.sessionChanged'));
    }
    return work();
  });
}

export async function clockIn(params: {
  user: AuthUser;
  elderlyId: string;
  token?: LocalWriteToken | null;
  nowMs?: number;
}): Promise<TimeEntryView> {
  const { user, elderlyId, token = null } = params;
  const capturedGen = token?.generation ?? getLocalWriteGeneration();
  const targetElderlyId = elderlyId.trim();
  if (!targetElderlyId) {
    throw new Error(t('timeEntries:errors.elderlyRequired'));
  }

  await requireActiveCaregiverRole(user, targetElderlyId);

  const created = await runSessionSafeWrite(token, targetElderlyId, capturedGen, async () => {
    await requireActiveCaregiverRole(user, targetElderlyId);
    await assertNoOpenEntryForCaregiver(user.userId);
    const clockInAt = params.nowMs ?? Date.now();
    return collection().create((record) => {
      record._raw.id = newUuid();
      record.elderlyId = targetElderlyId;
      record.caregiverId = user.userId;
      record.clockInAt = clockInAt;
      record.clockOutAt = null;
      record.status = 'OPEN';
      record.correctionReason = null;
      record.correctedAt = null;
    });
  });

  return toTimeEntryView(created);
}

export async function clockOut(params: {
  user: AuthUser;
  entryId: string;
  nowMs?: number;
}): Promise<TimeEntryView> {
  const { user, entryId } = params;
  const capturedGen = getLocalWriteGeneration();

  const updated = await writeLocal(async () => {
    if (getLocalWriteGeneration() !== capturedGen) {
      throw new Error(t('errors:localWrite.sessionChanged'));
    }
    const existing = await collection().find(entryId);
    if (existing.caregiverId !== user.userId) {
      throw new Error(t('timeEntries:errors.caregiverRoleRequired'));
    }
    if (existing.status !== 'OPEN') {
      throw new Error(t('timeEntries:errors.alreadyClosed'));
    }
    await requireActiveCaregiverRole(user, existing.elderlyId);

    const rawNow = params.nowMs ?? Date.now();
    // Guarantee clock_out_at > clock_in_at even if tapped within the same millisecond.
    const clockOutAt = Math.max(rawNow, existing.clockInAt + 1);
    return existing.update((record) => {
      record.clockOutAt = clockOutAt;
      record.status = 'CLOSED';
      record.correctionReason = null;
      record.correctedAt = null;
    });
  });

  return toTimeEntryView(updated);
}

export async function correctOverdueTimeEntry(params: {
  user: AuthUser;
  entryId: string;
  clockOutAt: number;
  reason: string;
  nowMs?: number;
}): Promise<TimeEntryView> {
  const { user, entryId, clockOutAt, reason } = params;
  const capturedGen = getLocalWriteGeneration();
  const nowMs = params.nowMs ?? Date.now();

  const updated = await writeLocal(async () => {
    if (getLocalWriteGeneration() !== capturedGen) {
      throw new Error(t('errors:localWrite.sessionChanged'));
    }
    const existing = await collection().find(entryId);
    if (existing.caregiverId !== user.userId) {
      throw new Error(t('timeEntries:errors.caregiverRoleRequired'));
    }
    if (existing.status !== 'OPEN') {
      throw new Error(t('timeEntries:errors.alreadyClosed'));
    }
    if (!isOverdueOpenEntry({ status: existing.status, clockInAt: existing.clockInAt }, nowMs)) {
      throw new Error(t('timeEntries:errors.notOverdue'));
    }
    const validationError = validateCorrectionInput(
      { status: existing.status, clockInAt: existing.clockInAt },
      clockOutAt,
      reason,
      nowMs,
    );
    if (validationError) {
      throw new Error(t(`timeEntries:errors.validation.${validationError}`));
    }
    await requireActiveCaregiverRole(user, existing.elderlyId);

    const trimmedReason = reason.trim();
    return existing.update((record) => {
      record.clockOutAt = clockOutAt;
      record.status = 'CORRECTED';
      record.correctionReason = trimmedReason;
      record.correctedAt = nowMs;
    });
  });

  return toTimeEntryView(updated);
}
