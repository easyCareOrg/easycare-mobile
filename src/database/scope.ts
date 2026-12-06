import { Q, type Query } from '@nozbe/watermelondb';
import type { AuthUser, Role } from '@/api/types';
import { database } from './index';
import type { CareMembership, CaregiverAssignment, Elderly } from './models';

export type ElderlyMembershipScope = {
  elderlyId: string;
  roles: Role[];
};

/**
 * Elderly people the signed-in user may see. The local database is never wiped,
 * so it can hold data from several users: every routine/task query must be
 * filtered by these ids.
 *
 * Primary source: `care_memberships` with `status = 'ACTIVE'`.
 * Legacy fallback (only when the user has zero `care_memberships` rows locally,
 * e.g. offline right after migration v6 before the first pull):
 * - Family coordinator: `elderlies.family_coordinator_id`.
 * - Caregiver: `caregiver_assignments` with status ACTIVE.
 */
type LegacyScopeQuery =
  | { kind: 'coordinator'; query: Query<Elderly> }
  | { kind: 'caregiver'; query: Query<CaregiverAssignment> };

function legacyScopeQuery(user: AuthUser): LegacyScopeQuery | null {
  // ELDERLY never uses legacy tables: only an active care_memberships row counts.
  if (user.role === 'ELDERLY' || !user.role) {
    return null;
  }
  if (user.role === 'FAMILY_COORDINATOR') {
    return {
      kind: 'coordinator',
      query: database
        .get<Elderly>('elderlies')
        .query(Q.where('family_coordinator_id', user.userId), Q.sortBy('created_at', Q.asc)),
    };
  }
  return {
    kind: 'caregiver',
    query: database
      .get<CaregiverAssignment>('caregiver_assignments')
      .query(Q.where('caregiver_id', user.userId), Q.where('status', 'ACTIVE')),
  };
}

/**
 * Membership rows for the signed-in user.
 * ELDERLY omits sortBy so Watermelon can use synchronous simple observation
 * (sortBy forces async reloading observation — see encodeMatcher/canEncode).
 * Operational roles keep created_at order: it drives the initial active ficha.
 */
function userMembershipsQuery(user: AuthUser): Query<CareMembership> {
  const collection = database.get<CareMembership>('care_memberships');
  if (user.role === 'ELDERLY') {
    return collection.query(Q.where('user_id', user.userId));
  }
  return collection.query(Q.where('user_id', user.userId), Q.sortBy('created_at', Q.asc));
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

function rolesOrFallback(parsed: Role[], fallbackRole: Role | null): Role[] {
  if (parsed.length > 0) {
    return parsed;
  }
  return fallbackRole ? [fallbackRole] : [];
}

function activeMembershipsFromRows(
  rows: CareMembership[],
  fallbackRole: Role | null,
): ElderlyMembershipScope[] {
  const byElderly = new Map<string, Set<Role>>();
  for (const row of rows) {
    if (row.status !== 'ACTIVE') {
      continue;
    }
    const roles = rolesOrFallback(row.parsedRoles, fallbackRole);
    const current = byElderly.get(row.elderlyId) ?? new Set<Role>();
    for (const role of roles) {
      current.add(role);
    }
    byElderly.set(row.elderlyId, current);
  }
  return Array.from(byElderly.entries()).map(([elderlyId, rolesSet]) => ({
    elderlyId,
    roles: Array.from(rolesSet),
  }));
}

async function fetchLegacyElderlyIds(user: AuthUser): Promise<string[]> {
  const scope = legacyScopeQuery(user);
  if (!scope) {
    return [];
  }
  if (scope.kind === 'coordinator') {
    return (await scope.query.fetch()).map((elderly) => elderly.id);
  }
  return uniqueIds((await scope.query.fetch()).map((assignment) => assignment.elderlyId));
}

export async function fetchElderlyMemberships(user: AuthUser): Promise<ElderlyMembershipScope[]> {
  const rows = await userMembershipsQuery(user).fetch();
  if (rows.length > 0) {
    return activeMembershipsFromRows(rows, user.role === 'ELDERLY' ? null : user.role);
  }
  if (!user.role || user.role === 'ELDERLY') {
    return [];
  }
  const legacyIds = await fetchLegacyElderlyIds(user);
  return legacyIds.map((elderlyId) => ({
    elderlyId,
    roles: [user.role as Role],
  }));
}

export async function fetchElderlyIds(user: AuthUser): Promise<string[]> {
  const memberships = await fetchElderlyMemberships(user);
  return memberships.map((membership) => membership.elderlyId);
}

/**
 * Calls `onChange` with the current active memberships and again whenever they change.
 * Returns the unsubscribe function.
 */
export function observeElderlyMemberships(
  user: AuthUser,
  onChange: (memberships: ElderlyMembershipScope[]) => void,
): () => void {
  let latestMembershipRows: CareMembership[] | null = null;
  const legacy = legacyScopeQuery(user);
  // Initialize before subscribe so an empty membership emission can resolve without waiting.
  let latestLegacyIds: string[] | null = legacy ? null : [];

  const roleFallback = user.role === 'ELDERLY' ? null : user.role;

  const emitIfReady = () => {
    if (latestMembershipRows === null) {
      return;
    }
    if (latestMembershipRows.length > 0) {
      onChange(activeMembershipsFromRows(latestMembershipRows, roleFallback));
      return;
    }
    if (latestLegacyIds !== null) {
      onChange(
        roleFallback
          ? latestLegacyIds.map((elderlyId) => ({
              elderlyId,
              roles: [roleFallback],
            }))
          : [],
      );
    }
  };

  const membershipSubscription = userMembershipsQuery(user)
    .observeWithColumns(['user_id', 'elderly_id', 'roles', 'status'])
    .subscribe((rows) => {
      latestMembershipRows = rows;
      emitIfReady();
    });

  const legacySubscription = legacy
    ? legacy.kind === 'coordinator'
      ? legacy.query.observeWithColumns(['family_coordinator_id']).subscribe((elderlies) => {
          latestLegacyIds = elderlies.map((elderly) => elderly.id);
          emitIfReady();
        })
      : legacy.query.observeWithColumns(['status', 'elderly_id']).subscribe((assignments) => {
          latestLegacyIds = uniqueIds(assignments.map((assignment) => assignment.elderlyId));
          emitIfReady();
        })
    : null;

  return () => {
    membershipSubscription.unsubscribe();
    legacySubscription?.unsubscribe();
  };
}

/** Calls `onChange` with the current ids and again whenever they change. Returns the unsubscribe function. */
export function observeElderlyIds(user: AuthUser, onChange: (ids: string[]) => void): () => void {
  return observeElderlyMemberships(user, (memberships) => {
    onChange(memberships.map((membership) => membership.elderlyId));
  });
}

const selectedElderlyKey = (userId: string) => `easycare.selectedElderlyId:${userId}`;

export async function loadPersistedSelectedElderlyId(userId: string): Promise<string | null> {
  const value = await database.localStorage.get<string>(selectedElderlyKey(userId));
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export async function savePersistedSelectedElderlyId(
  userId: string,
  elderlyId: string | null,
): Promise<void> {
  if (!elderlyId) {
    await database.localStorage.remove(selectedElderlyKey(userId));
    return;
  }
  await database.localStorage.set(selectedElderlyKey(userId), elderlyId);
}
