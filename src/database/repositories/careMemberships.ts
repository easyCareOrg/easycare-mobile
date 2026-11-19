import { Q } from '@nozbe/watermelondb';
import type { Role } from '@/api/types';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import { CareMembership, type MembershipStatus } from '../models/CareMembership';

export type MembershipSnapshot = {
  id: string;
  roles: readonly Role[];
  status: MembershipStatus;
};

/**
 * Returns true if applying `(nextRoles, nextStatus)` to `targetMembershipId`
 * would leave the circle with zero active `FAMILY_COORDINATOR` members.
 */
export function wouldOrphanCoordinators(
  memberships: readonly MembershipSnapshot[],
  targetMembershipId: string,
  nextRoles: readonly Role[],
  nextStatus: MembershipStatus,
): boolean {
  let remainingActiveCoordinators = 0;
  for (const item of memberships) {
    const roles = item.id === targetMembershipId ? nextRoles : item.roles;
    const status = item.id === targetMembershipId ? nextStatus : item.status;
    if (status === 'ACTIVE' && roles.includes('FAMILY_COORDINATOR')) {
      remainingActiveCoordinators += 1;
    }
  }
  return remainingActiveCoordinators < 1;
}

async function fetchElderlySnapshots(elderlyId: string): Promise<MembershipSnapshot[]> {
  const rows = await database
    .get<CareMembership>('care_memberships')
    .query(Q.where('elderly_id', elderlyId))
    .fetch();
  return rows.map((row) => ({
    id: row.id,
    roles: row.parsedRoles,
    status: row.status,
  }));
}

export async function updateCareMembershipRoles(
  membership: CareMembership,
  newRoles: Role[],
): Promise<void> {
  const serialized = CareMembership.serializeRoles(newRoles);
  const normalizedRoles = CareMembership.parseRoles(serialized);
  if (normalizedRoles.length === 0) {
    throw new Error('Selecciona al menos un rol activo o desvincula al miembro.');
  }
  if (membership.parsedRoles.includes('ELDERLY') || normalizedRoles.includes('ELDERLY')) {
    throw new Error('El acceso de adulto mayor solo se concede o revoca por invitación.');
  }

  await writeLocal(async () => {
    const snapshots = await fetchElderlySnapshots(membership.elderlyId);
    if (wouldOrphanCoordinators(snapshots, membership.id, normalizedRoles, 'ACTIVE')) {
      throw new Error('El adulto mayor debe conservar al menos un coordinador familiar activo.');
    }
    await membership.update((record) => {
      record.roles = serialized;
      record.status = 'ACTIVE';
    });
  });
}

export async function setCareMembershipStatus(
  membership: CareMembership,
  nextStatus: MembershipStatus,
): Promise<void> {
  await writeLocal(async () => {
    const currentRoles = membership.parsedRoles;
    if (nextStatus === 'ACTIVE' && currentRoles.length === 0) {
      throw new Error('No se puede reactivar una membresía sin roles asignados.');
    }
    const snapshots = await fetchElderlySnapshots(membership.elderlyId);
    if (wouldOrphanCoordinators(snapshots, membership.id, currentRoles, nextStatus)) {
      throw new Error('El adulto mayor debe conservar al menos un coordinador familiar activo.');
    }
    await membership.update((record) => {
      record.status = nextStatus;
    });
  });
}

export async function suspendCareMembership(membership: CareMembership): Promise<void> {
  await setCareMembershipStatus(membership, 'INACTIVE');
}

export async function reactivateCareMembership(membership: CareMembership): Promise<void> {
  if (membership.status === 'REVOKED') {
    throw new Error('Una membresía desvinculada definitivamente no puede reactivarse.');
  }
  if (membership.parsedRoles.length === 0) {
    await updateCareMembershipRoles(membership, ['CAREGIVER']);
    return;
  }
  await setCareMembershipStatus(membership, 'ACTIVE');
}

export async function revokeCareMembership(membership: CareMembership): Promise<void> {
  await setCareMembershipStatus(membership, 'REVOKED');
}
