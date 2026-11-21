import type { Role } from '@/api/types';

export const ALL_ROLES: readonly Role[] = ['CAREGIVER', 'ELDERLY', 'FAMILY_COORDINATOR'];

export const OPERATIONAL_ROLES: readonly Role[] = ['FAMILY_COORDINATOR', 'CAREGIVER'];

const ROLE_SET = new Set<Role>(ALL_ROLES);

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && ROLE_SET.has(value as Role);
}

export function parseStoredRole(value: unknown): Role | null {
  return isRole(value) ? value : null;
}

export function isElderlyRole(role: Role | null | undefined): boolean {
  return role === 'ELDERLY';
}

/** True when the membership/account is exclusively the adult-mayor profile. */
export function isElderlyOnlyRoles(roles: readonly Role[]): boolean {
  return roles.length > 0 && roles.every((role) => role === 'ELDERLY');
}

export function hasOperationalRole(roles: readonly Role[]): boolean {
  return roles.some((role) => role === 'FAMILY_COORDINATOR' || role === 'CAREGIVER');
}
