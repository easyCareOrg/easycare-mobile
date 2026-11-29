import type { Role } from '@/api/types';
import { t } from '@/i18n/core';

export type ProfilePlaceholderKey = 'notifications' | 'accessibility' | 'faq';
export type ProfileCircleActionKey = 'care-circle' | 'join-circle';

export type ProfilePlaceholderMeta = {
  key: ProfilePlaceholderKey;
  title: string;
  badge: string;
  description: string;
};

function createPlaceholderMeta(key: ProfilePlaceholderKey): ProfilePlaceholderMeta {
  return {
    key,
    get title() {
      return t(`profile:placeholders.${key}.title`);
    },
    get badge() {
      return t('profile:placeholders.badge');
    },
    get description() {
      return t(`profile:placeholders.${key}.description`);
    },
  };
}

export const PROFILE_PLACEHOLDERS: Record<ProfilePlaceholderKey, ProfilePlaceholderMeta> = {
  notifications: createPlaceholderMeta('notifications'),
  accessibility: createPlaceholderMeta('accessibility'),
  faq: createPlaceholderMeta('faq'),
};

export const DELETE_ACCOUNT_COUNTDOWN_SECONDS = 3;

export function getDeleteAccountConfirmLabel(
  remainingSeconds: number,
  isDeleting: boolean,
): string {
  if (isDeleting) {
    return t('profile:deleteAccount.deleting');
  }
  const safeRemaining = Math.max(0, Math.ceil(remainingSeconds));
  if (safeRemaining > 0) {
    return t('profile:deleteAccount.confirmCountdown', { seconds: safeRemaining });
  }
  return t('profile:deleteAccount.confirmFinal');
}

export type ProfileUserIdentity = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
};

export function getUserFullName(user: ProfileUserIdentity | null | undefined): string {
  if (!user) {
    return t('profile:identity.loading');
  }
  const full = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  return full || user.email?.trim() || t('profile:identity.accountFallback');
}

export function getUserInitials(user: ProfileUserIdentity | null | undefined): string {
  if (!user) {
    return '?';
  }
  const first = (user.firstName ?? '').trim();
  const last = (user.lastName ?? '').trim();

  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }
  if (first) {
    const parts = first.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    }
    return first.slice(0, 2).toUpperCase();
  }
  if (last) {
    return last.slice(0, 2).toUpperCase();
  }
  const email = (user.email ?? '').trim();
  if (email) {
    return email.charAt(0).toUpperCase();
  }
  return '?';
}

export function formatProfileRolesLabel(
  contextualRoles: readonly Role[],
  fallbackRole: Role | null | undefined,
): string {
  if (contextualRoles.length > 0) {
    if (
      contextualRoles.includes('ELDERLY') &&
      contextualRoles.every((role) => role === 'ELDERLY')
    ) {
      return t('profile:roles.elderly');
    }
    const hasCoordinator = contextualRoles.includes('FAMILY_COORDINATOR');
    const hasCaregiver = contextualRoles.includes('CAREGIVER');
    if (hasCoordinator && hasCaregiver) {
      return t('profile:roles.coordinatorAndCaregiver');
    }
    if (hasCoordinator) {
      return t('profile:roles.coordinator');
    }
    if (hasCaregiver) {
      return t('profile:roles.caregiver');
    }
    if (contextualRoles.includes('ELDERLY')) {
      return t('profile:roles.elderly');
    }
    return t('profile:roles.none');
  }

  if (fallbackRole === 'FAMILY_COORDINATOR') {
    return t('profile:roles.coordinator');
  }
  if (fallbackRole === 'CAREGIVER') {
    return t('profile:roles.caregiver');
  }
  if (fallbackRole === 'ELDERLY') {
    return t('profile:roles.elderly');
  }
  return t('profile:identity.accountFallback');
}

/**
 * Additive circle-management actions shown in Profile:
 * - Coordinator only -> `Círculo de cuidado` (where member invitation lives)
 * - Caregiver only -> `Unirme a otro círculo` (QR / temporary code)
 * - Combined role -> both actions without duplicating sections
 * - No active role yet -> `Unirme a otro círculo`
 */
export function getProfileCircleActions(permissions: {
  canCoordinate: boolean;
  canCaregive: boolean;
}): ProfileCircleActionKey[] {
  const actions: ProfileCircleActionKey[] = [];
  if (permissions.canCoordinate) {
    actions.push('care-circle');
  }
  if (permissions.canCaregive || !permissions.canCoordinate) {
    actions.push('join-circle');
  }
  return actions;
}
