import type { Role } from '@/api/types';
import type { BadgeTone } from '@/components/ds/variants';
import type { MembershipStatus } from '@/database/models/CareMembership';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { t } from '@/i18n/core';

export type CareCircleStatusFilter = 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REVOKED';
export type CareCircleTopActionKey = 'add-elderly' | 'join-circle';

export type CareCircleFilterCounts = {
  activeCount: number;
  pendingCount: number;
  inactiveCount: number;
  revokedCount: number;
};

export type CareCircleFilterOption = {
  key: CareCircleStatusFilter;
  label: string;
  accessibilityLabel: string;
};

/**
 * Additive top actions for the Care Circle screen:
 * - Coordinator only -> `add-elderly` + `join-circle` (joining another circle is account-level)
 * - Caregiver only -> `join-circle` ("Unirme a otro círculo")
 * - Combined role -> `add-elderly` + `join-circle`
 * - No active role yet -> `add-elderly` + `join-circle`
 */
export function getCareCircleTopActions(permissions: {
  canCoordinate: boolean;
  canCaregive: boolean;
}): CareCircleTopActionKey[] {
  const actions: CareCircleTopActionKey[] = [];
  if (permissions.canCoordinate || !permissions.canCaregive) {
    actions.push('add-elderly');
  }
  actions.push('join-circle');
  return actions;
}

export function hasDualCareRole(roles: readonly Role[]): boolean {
  return roles.includes('FAMILY_COORDINATOR') && roles.includes('CAREGIVER');
}

export function canCoordinateCircle(roles: readonly Role[] | undefined): boolean {
  return Boolean(roles?.includes('FAMILY_COORDINATOR'));
}

/**
 * Compact labels for the 4-tab minimalist SegmentedControl so all options fit
 * comfortably on 393px screens while preserving full accessibility labels.
 */
export function buildCareCircleFilterOptions(
  counts: CareCircleFilterCounts,
): CareCircleFilterOption[] {
  return [
    {
      key: 'ACTIVE',
      label:
        counts.activeCount > 0
          ? t('careCircle:filters.activeCount', { count: counts.activeCount })
          : t('careCircle:filters.active'),
      accessibilityLabel: t('careCircle:filters.activeA11y', { count: counts.activeCount }),
    },
    {
      key: 'PENDING',
      label:
        counts.pendingCount > 0
          ? t('careCircle:filters.pendingCount', { count: counts.pendingCount })
          : t('careCircle:filters.pending'),
      accessibilityLabel: t('careCircle:filters.pendingA11y', { count: counts.pendingCount }),
    },
    {
      key: 'INACTIVE',
      label:
        counts.inactiveCount > 0
          ? t('careCircle:filters.inactiveCount', { count: counts.inactiveCount })
          : t('careCircle:filters.inactive'),
      accessibilityLabel: t('careCircle:filters.inactiveA11y', { count: counts.inactiveCount }),
    },
    {
      key: 'REVOKED',
      label:
        counts.revokedCount > 0
          ? t('careCircle:filters.revokedCount', { count: counts.revokedCount })
          : t('careCircle:filters.revoked'),
      accessibilityLabel: t('careCircle:filters.revokedA11y', { count: counts.revokedCount }),
    },
  ];
}

export function getEmptyCareCircleFilterMessage(filter: CareCircleStatusFilter): string {
  switch (filter) {
    case 'ACTIVE':
      return t('careCircle:empty.active');
    case 'PENDING':
      return t('careCircle:empty.pending');
    case 'INACTIVE':
      return t('careCircle:empty.inactive');
    case 'REVOKED':
      return t('careCircle:empty.revoked');
  }
}

export function getMemberStatusMeta(status: MembershipStatus): {
  label: string;
  tone: BadgeTone;
  sentenceLabel: string;
} {
  if (status === 'ACTIVE') {
    return {
      label: t('careCircle:status.active'),
      tone: 'brand',
      sentenceLabel: t('careCircle:status.active'),
    };
  }
  if (status === 'INACTIVE') {
    return {
      label: t('careCircle:status.suspended'),
      tone: 'warning',
      sentenceLabel: t('careCircle:status.suspendedSentence'),
    };
  }
  return {
    label: t('careCircle:status.revoked'),
    tone: 'danger',
    sentenceLabel: t('careCircle:status.revoked'),
  };
}

export function formatInviteExpiryShort(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return t('careCircle:invite.validSevenDays');
  }
  return t('careCircle:invite.expiresOn', {
    date: parsed.toLocaleDateString(getDateBcp47Tag(), {
      day: 'numeric',
      month: 'short',
    }),
  });
}

export function buildRoleChangeCopy(
  member: { fullName: string; isCurrentUser: boolean },
  role: Role,
  enabled: boolean,
): { title: string; description: string } {
  const name = member.fullName;
  if (role === 'FAMILY_COORDINATOR') {
    if (enabled) {
      return {
        title: t('careCircle:roleChange.addCoordinator.title'),
        description: member.isCurrentUser
          ? t('careCircle:roleChange.addCoordinator.self')
          : t('careCircle:roleChange.addCoordinator.other', { name }),
      };
    }
    return {
      title: t('careCircle:roleChange.removeCoordinator.title'),
      description: member.isCurrentUser
        ? t('careCircle:roleChange.removeCoordinator.self')
        : t('careCircle:roleChange.removeCoordinator.other', { name }),
    };
  }

  if (enabled) {
    return {
      title: t('careCircle:roleChange.addCaregiver.title'),
      description: member.isCurrentUser
        ? t('careCircle:roleChange.addCaregiver.self')
        : t('careCircle:roleChange.addCaregiver.other', { name }),
    };
  }

  return {
    title: t('careCircle:roleChange.removeCaregiver.title'),
    description: member.isCurrentUser
      ? t('careCircle:roleChange.removeCaregiver.self')
      : t('careCircle:roleChange.removeCaregiver.other', { name }),
  };
}
