import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import type { CareMembership, MembershipStatus, User } from '@/database/models';
import { getDateBcp47Tag } from '@/i18n/dateLocale';

export type CareCircleMemberItem = {
  membership: CareMembership;
  user: User | null;
  userId: string;
  fullName: string;
  initials: string;
  email: string;
  roles: Role[];
  status: MembershipStatus;
  isCurrentUser: boolean;
  isSoleActiveCoordinator: boolean;
};

function computeInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0);
  const last = lastName.trim().charAt(0);
  const combined = `${first}${last}`.toUpperCase();
  return combined || '?';
}

export function useCareMemberships(elderlyId: string | null) {
  const { t, i18n } = useTranslation('common');
  const sortLocale = getDateBcp47Tag(i18n.language);
  const { user: currentUser } = useAuth();
  const [loadedMemberships, setLoadedMemberships] = useState<{
    elderlyId: string;
    records: CareMembership[];
  } | null>(null);
  const [loadedUsers, setLoadedUsers] = useState<{
    key: string;
    records: User[];
  } | null>(null);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = database
      .get<CareMembership>('care_memberships')
      .query(Q.where('elderly_id', elderlyId), Q.sortBy('created_at', Q.asc))
      .observeWithColumns(['roles', 'status', 'user_id'])
      .subscribe((records) => {
        setLoadedMemberships({ elderlyId, records });
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  const membershipRecords = useMemo(() => {
    if (!elderlyId || loadedMemberships?.elderlyId !== elderlyId) {
      return [];
    }
    return loadedMemberships.records;
  }, [elderlyId, loadedMemberships]);

  const userIds = useMemo(
    () => Array.from(new Set(membershipRecords.map((m) => m.userId))),
    [membershipRecords],
  );
  const userIdsKey = useMemo(() => userIds.join(','), [userIds]);

  useEffect(() => {
    if (userIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(userIds)))
      .observeWithColumns(['first_name', 'last_name', 'email', 'role', 'phone'])
      .subscribe((records) => {
        setLoadedUsers({ key: userIdsKey, records });
      });
    return () => subscription.unsubscribe();
  }, [userIdsKey, userIds]);

  const activeCoordinatorCount = useMemo(
    () =>
      membershipRecords.filter(
        (m) => m.status === 'ACTIVE' && m.parsedRoles.includes('FAMILY_COORDINATOR'),
      ).length,
    [membershipRecords],
  );

  const members = useMemo<CareCircleMemberItem[]>(() => {
    const usersById = new Map<string, User>();
    if (loadedUsers?.key === userIdsKey) {
      for (const record of loadedUsers.records) {
        usersById.set(record.id, record);
      }
    }

    return membershipRecords
      .map((membership): CareCircleMemberItem => {
        const memberUser = usersById.get(membership.userId) ?? null;
        const isCurrentUser = Boolean(currentUser && currentUser.userId === membership.userId);
        const firstName =
          memberUser?.firstName ?? (isCurrentUser ? (currentUser?.firstName ?? '') : '');
        const lastName =
          memberUser?.lastName ?? (isCurrentUser ? (currentUser?.lastName ?? '') : '');
        const fullName = `${firstName} ${lastName}`.trim() || t('member.circleMemberFallback');
        const email = memberUser?.email ?? (isCurrentUser ? (currentUser?.email ?? '') : '');
        const roles = membership.parsedRoles;
        const isActiveCoordinator =
          membership.status === 'ACTIVE' && roles.includes('FAMILY_COORDINATOR');

        return {
          membership,
          user: memberUser,
          userId: membership.userId,
          fullName,
          initials: computeInitials(firstName, lastName),
          email,
          roles,
          status: membership.status,
          isCurrentUser,
          isSoleActiveCoordinator: isActiveCoordinator && activeCoordinatorCount <= 1,
        };
      })
      .sort((a, b) => {
        const rank = (status: MembershipStatus) =>
          status === 'ACTIVE' ? 0 : status === 'INACTIVE' ? 1 : 2;
        const statusDiff = rank(a.status) - rank(b.status);
        if (statusDiff !== 0) {
          return statusDiff;
        }
        if (a.isCurrentUser !== b.isCurrentUser) {
          return a.isCurrentUser ? -1 : 1;
        }
        return a.fullName.localeCompare(b.fullName, sortLocale);
      });
  }, [
    membershipRecords,
    loadedUsers,
    userIdsKey,
    currentUser,
    activeCoordinatorCount,
    sortLocale,
    t,
  ]);

  const activeCount = useMemo(() => members.filter((m) => m.status === 'ACTIVE').length, [members]);
  const inactiveCount = useMemo(
    () => members.filter((m) => m.status === 'INACTIVE').length,
    [members],
  );
  const revokedCount = useMemo(
    () => members.filter((m) => m.status === 'REVOKED').length,
    [members],
  );

  const isLoading = Boolean(
    elderlyId &&
    (loadedMemberships?.elderlyId !== elderlyId ||
      (userIds.length > 0 && loadedUsers?.key !== userIdsKey)),
  );

  return {
    members,
    activeCount,
    inactiveCount,
    revokedCount,
    activeCoordinatorCount,
    isLoading,
  };
}
