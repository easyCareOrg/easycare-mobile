import { Q, type Query } from '@nozbe/watermelondb';
import type { AuthUser } from '@/api/types';
import { database } from './index';
import type { CaregiverAssignment, Elderly } from './models';

/**
 * Elderly people the signed-in user may see. The local database is never wiped,
 * so it can hold data from several users: every routine/task query must be
 * filtered by these ids.
 *
 * - Family coordinator: `elderlies.family_coordinator_id`.
 * - Caregiver: `caregiver_assignments` with status ACTIVE.
 */
type ScopeQuery =
  | { kind: 'coordinator'; query: Query<Elderly> }
  | { kind: 'caregiver'; query: Query<CaregiverAssignment> };

function scopeQuery(user: AuthUser): ScopeQuery {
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

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export async function fetchElderlyIds(user: AuthUser): Promise<string[]> {
  const scope = scopeQuery(user);
  if (scope.kind === 'coordinator') {
    return (await scope.query.fetch()).map((elderly) => elderly.id);
  }
  return uniqueIds((await scope.query.fetch()).map((assignment) => assignment.elderlyId));
}

/** Calls `onChange` with the current ids and again whenever they change. Returns the unsubscribe function. */
export function observeElderlyIds(user: AuthUser, onChange: (ids: string[]) => void): () => void {
  const scope = scopeQuery(user);
  const subscription =
    scope.kind === 'coordinator'
      ? scope.query
          .observeWithColumns(['family_coordinator_id'])
          .subscribe((elderlies) => onChange(elderlies.map((elderly) => elderly.id)))
      : scope.query
          .observeWithColumns(['status', 'elderly_id'])
          .subscribe((assignments) =>
            onChange(uniqueIds(assignments.map((assignment) => assignment.elderlyId))),
          );
  return () => subscription.unsubscribe();
}
