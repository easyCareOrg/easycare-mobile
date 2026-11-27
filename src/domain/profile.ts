import type { Role } from '@/api/types';

export type ProfilePlaceholderKey = 'notifications' | 'accessibility' | 'faq';
export type ProfileCircleActionKey = 'care-circle' | 'join-circle';

export type ProfilePlaceholderMeta = {
  key: ProfilePlaceholderKey;
  title: string;
  badge: string;
  description: string;
};

export const PROFILE_PLACEHOLDERS: Record<ProfilePlaceholderKey, ProfilePlaceholderMeta> = {
  notifications: {
    key: 'notifications',
    title: 'Notificaciones',
    badge: 'Próximamente',
    description:
      'Muy pronto podrás configurar aquí tus preferencias de recordatorios, avisos de medicación y alertas del círculo de cuidado.',
  },
  accessibility: {
    key: 'accessibility',
    title: 'Accesibilidad',
    badge: 'Próximamente',
    description:
      'Muy pronto podrás personalizar el tamaño de texto, el contraste y otras ayudas visuales de easyCare.',
  },
  faq: {
    key: 'faq',
    title: 'FAQ',
    badge: 'Próximamente',
    description:
      'Muy pronto encontrarás aquí guías rápidas y respuestas a las dudas más frecuentes sobre el uso de easyCare.',
  },
};

export const DELETE_ACCOUNT_COUNTDOWN_SECONDS = 3;

export function getDeleteAccountConfirmLabel(
  remainingSeconds: number,
  isDeleting: boolean,
): string {
  if (isDeleting) {
    return 'Borrando cuenta…';
  }
  const safeRemaining = Math.max(0, Math.ceil(remainingSeconds));
  if (safeRemaining > 0) {
    return `Borrar cuenta (${safeRemaining}s)`;
  }
  return 'Borrar cuenta definitivamente';
}

export type ProfileUserIdentity = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
};

export function getUserFullName(user: ProfileUserIdentity | null | undefined): string {
  if (!user) {
    return 'Cargando perfil…';
  }
  const full = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  return full || user.email?.trim() || 'Cuenta en easyCare';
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
      return 'Adulto mayor';
    }
    const hasCoordinator = contextualRoles.includes('FAMILY_COORDINATOR');
    const hasCaregiver = contextualRoles.includes('CAREGIVER');
    if (hasCoordinator && hasCaregiver) {
      return 'Coordinador y Cuidador';
    }
    if (hasCoordinator) {
      return 'Coordinador familiar';
    }
    if (hasCaregiver) {
      return 'Cuidador/a';
    }
    if (contextualRoles.includes('ELDERLY')) {
      return 'Adulto mayor';
    }
    return 'Sin rol activo';
  }

  if (fallbackRole === 'FAMILY_COORDINATOR') {
    return 'Coordinador familiar';
  }
  if (fallbackRole === 'CAREGIVER') {
    return 'Cuidador/a';
  }
  if (fallbackRole === 'ELDERLY') {
    return 'Adulto mayor';
  }
  return 'Cuenta en easyCare';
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
