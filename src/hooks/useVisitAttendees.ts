import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Q } from '@nozbe/watermelondb';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import type { CaregiverAssignment, Elderly, User } from '@/database/models';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import type { CareCircleMemberItem } from './useCareMemberships';

export type AttendeeCandidate = {
  userId: string;
  fullName: string;
  roles: Role[];
  isCurrentUser: boolean;
};

type LegacyRows = {
  key: string;
  coordinatorId: string | null;
  caregiverIds: string[];
};

/**
 * People who can accompany or receive a professional, with the backend's rule
 * (SyncPushGuard.activeRolesOf): a user with membership rows for this elderly counts only if one
 * is ACTIVE with roles; a user with no membership rows falls back to the legacy tables
 * (elderlies.family_coordinator_id and ACTIVE caregiver_assignments).
 */
export function useVisitAttendees(
  elderlyId: string | null,
  members: CareCircleMemberItem[],
  membersLoading: boolean,
): { candidates: AttendeeCandidate[]; isLoading: boolean } {
  const { t, i18n } = useTranslation('common');
  const sortLocale = getDateBcp47Tag(i18n.language);
  const { user: currentUser } = useAuth();
  const [legacy, setLegacy] = useState<LegacyRows | null>(null);
  const [legacyUsers, setLegacyUsers] = useState<{ key: string; records: User[] } | null>(null);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    let coordinatorId: string | null = null;
    let caregiverIds: string[] = [];
    let elderlyLoaded = false;
    let assignmentsLoaded = false;
    const publish = () => {
      if (elderlyLoaded && assignmentsLoaded) {
        setLegacy({ key: elderlyId, coordinatorId, caregiverIds });
      }
    };
    const elderlySub = database
      .get<Elderly>('elderlies')
      .query(Q.where('id', elderlyId))
      .observeWithColumns(['family_coordinator_id'])
      .subscribe((rows) => {
        coordinatorId = rows[0]?.familyCoordinatorId ?? null;
        elderlyLoaded = true;
        publish();
      });
    const assignmentSub = database
      .get<CaregiverAssignment>('caregiver_assignments')
      .query(Q.where('elderly_id', elderlyId), Q.where('status', 'ACTIVE'))
      .observeWithColumns(['caregiver_id', 'status'])
      .subscribe((rows) => {
        caregiverIds = [...new Set(rows.map((row) => row.caregiverId))];
        assignmentsLoaded = true;
        publish();
      });
    return () => {
      elderlySub.unsubscribe();
      assignmentSub.unsubscribe();
    };
  }, [elderlyId]);

  const currentLegacy = legacy && legacy.key === elderlyId ? legacy : null;
  const withMembershipRows = useMemo(() => new Set(members.map((m) => m.userId)), [members]);

  // Legacy roles only for users without any membership row for this elderly.
  const legacyRoles = useMemo(() => {
    const roles = new Map<string, Role[]>();
    if (!currentLegacy) {
      return roles;
    }
    const add = (userId: string, role: Role) => {
      if (withMembershipRows.has(userId)) {
        return;
      }
      roles.set(userId, [...(roles.get(userId) ?? []), role]);
    };
    if (currentLegacy.coordinatorId) {
      add(currentLegacy.coordinatorId, 'FAMILY_COORDINATOR');
    }
    for (const caregiverId of currentLegacy.caregiverIds) {
      add(caregiverId, 'CAREGIVER');
    }
    return roles;
  }, [currentLegacy, withMembershipRows]);

  const legacyIds = useMemo(() => [...legacyRoles.keys()].sort(), [legacyRoles]);
  const legacyKey = `${elderlyId}|${legacyIds.join(',')}`;

  useEffect(() => {
    if (legacyIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(legacyIds)))
      .observeWithColumns(['first_name', 'last_name'])
      .subscribe((records) => setLegacyUsers({ key: legacyKey, records }));
    return () => subscription.unsubscribe();
  }, [legacyKey, legacyIds]);

  const candidates = useMemo(() => {
    const list: AttendeeCandidate[] = members
      .filter((member) => member.status === 'ACTIVE' && member.roles.length > 0)
      .map((member) => ({
        userId: member.userId,
        fullName: member.fullName,
        roles: member.roles,
        isCurrentUser: member.isCurrentUser,
      }));
    const usersById = new Map(
      (legacyUsers?.key === legacyKey ? legacyUsers.records : []).map((u) => [u.id, u]),
    );
    for (const [userId, roles] of legacyRoles) {
      const user = usersById.get(userId);
      const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : '';
      list.push({
        userId,
        fullName: fullName || t('member.circleMemberFallback'),
        roles,
        isCurrentUser: userId === currentUser?.userId,
      });
    }
    return list.sort((a, b) => a.fullName.localeCompare(b.fullName, sortLocale));
  }, [members, legacyRoles, legacyUsers, legacyKey, currentUser, sortLocale, t]);

  return {
    candidates,
    isLoading:
      Boolean(elderlyId) &&
      (membersLoading ||
        currentLegacy === null ||
        (legacyIds.length > 0 && legacyUsers?.key !== legacyKey)),
  };
}
