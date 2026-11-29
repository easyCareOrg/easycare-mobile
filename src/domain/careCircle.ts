import type { Role } from '@/api/types';
import type { BadgeTone } from '@/components/ds/variants';
import type { MembershipStatus } from '@/database/models/CareMembership';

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
 * comfortably on 393px screens while preserving full Spanish accessibility labels.
 */
export function buildCareCircleFilterOptions(
  counts: CareCircleFilterCounts,
): CareCircleFilterOption[] {
  return [
    {
      key: 'ACTIVE',
      label: counts.activeCount > 0 ? `Activos (${counts.activeCount})` : 'Activos',
      accessibilityLabel: `Activos (${counts.activeCount})`,
    },
    {
      key: 'PENDING',
      label: counts.pendingCount > 0 ? `Pend. (${counts.pendingCount})` : 'Pendientes',
      accessibilityLabel: `Invitaciones pendientes (${counts.pendingCount})`,
    },
    {
      key: 'INACTIVE',
      label: counts.inactiveCount > 0 ? `Pausa (${counts.inactiveCount})` : 'Pausa',
      accessibilityLabel: `Suspendidos (${counts.inactiveCount})`,
    },
    {
      key: 'REVOKED',
      label: counts.revokedCount > 0 ? `Bajas (${counts.revokedCount})` : 'Bajas',
      accessibilityLabel: `Desvinculados (${counts.revokedCount})`,
    },
  ];
}

export function getEmptyCareCircleFilterMessage(filter: CareCircleStatusFilter): string {
  switch (filter) {
    case 'ACTIVE':
      return 'No hay miembros activos en este círculo.';
    case 'PENDING':
      return 'No hay invitaciones pendientes de aceptar.';
    case 'INACTIVE':
      return 'No hay miembros suspendidos temporalmente.';
    case 'REVOKED':
      return 'No hay miembros desvinculados.';
  }
}

export function getMemberStatusMeta(status: MembershipStatus): {
  label: string;
  tone: BadgeTone;
  sentenceLabel: string;
} {
  if (status === 'ACTIVE') {
    return { label: 'Activo', tone: 'brand', sentenceLabel: 'Activo' };
  }
  if (status === 'INACTIVE') {
    return { label: 'Suspendido', tone: 'warning', sentenceLabel: 'Suspendido temporalmente' };
  }
  return { label: 'Desvinculado', tone: 'danger', sentenceLabel: 'Desvinculado' };
}

export function formatInviteExpiryShort(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Válida 7 días';
  }
  return `Caduca ${parsed.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  })}`;
}

export function buildRoleChangeCopy(
  member: { fullName: string; isCurrentUser: boolean },
  role: Role,
  enabled: boolean,
): { title: string; description: string } {
  if (role === 'FAMILY_COORDINATOR') {
    if (enabled) {
      return {
        title: 'Añadir rol de Coordinador',
        description: member.isCurrentUser
          ? '¿Quieres añadirte el rol de Coordinador Familiar? Podrás gestionar pautas médicas, rutinas y permisos del equipo.'
          : `¿Quieres otorgar permisos de Coordinador Familiar a ${member.fullName}? Podrá gestionar pautas médicas, rutinas y los miembros del círculo.`,
      };
    }
    return {
      title: 'Quitar rol de Coordinador',
      description: member.isCurrentUser
        ? '¿Quieres quitarte el rol de Coordinador Familiar? Dejarás de poder gestionar miembros del equipo o editar pautas médicas en este círculo.'
        : `¿Quieres retirar el rol de Coordinador Familiar a ${member.fullName}? Conservará únicamente sus permisos como cuidador/a.`,
    };
  }

  if (enabled) {
    return {
      title: 'Añadir rol de Cuidador/a',
      description: member.isCurrentUser
        ? '¿Quieres añadirte el rol de Cuidador/a? Podrás completar tareas diarias, registrar tomas de medicación y añadir entradas en la bitácora.'
        : `¿Quieres añadir el rol de Cuidador/a a ${member.fullName}? Podrá completar tareas, registrar tomas y escribir en la bitácora.`,
    };
  }

  return {
    title: 'Quitar rol de Cuidador/a',
    description: member.isCurrentUser
      ? '¿Quieres quitarte el rol de Cuidador/a? Conservarás la coordinación familiar y médica, pero dejarás de registrar tomas y entradas operativas.'
      : `¿Quieres retirar el rol de Cuidador/a a ${member.fullName}? Conservará únicamente sus permisos de coordinación.`,
  };
}
