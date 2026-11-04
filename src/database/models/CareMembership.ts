import { Model } from '@nozbe/watermelondb';
import { date, field, readonly } from '@nozbe/watermelondb/decorators';
import type { Role } from '@/api/types';

export type MembershipStatus = 'ACTIVE' | 'INACTIVE' | 'REVOKED';

const VALID_ROLES = new Set<Role>(['FAMILY_COORDINATOR', 'CAREGIVER']);

export class CareMembership extends Model {
  static table = 'care_memberships';

  @field('elderly_id') declare elderlyId: string;
  @field('user_id') declare userId: string;
  @field('roles') declare roles: string;
  @field('status') declare status: MembershipStatus;
  @readonly @date('created_at') declare createdAt: Date;
  @readonly @date('updated_at') declare updatedAt: Date;

  static parseRoles(raw: string | null | undefined): Role[] {
    if (!raw || !raw.trim()) {
      return [];
    }
    const trimmed = raw.trim();
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(
            parsed.filter(
              (item): item is Role => typeof item === 'string' && VALID_ROLES.has(item as Role),
            ),
          ),
        );
      }
    } catch {
      // Fallback for comma-separated strings
    }
    return Array.from(
      new Set(
        trimmed
          .replace(/^\[|\]$/g, '')
          .split(',')
          .map((token) => token.replace(/['"]/g, '').trim())
          .filter((token): token is Role => VALID_ROLES.has(token as Role)),
      ),
    );
  }

  get parsedRoles(): Role[] {
    return CareMembership.parseRoles(this.roles);
  }

  hasRole(role: Role): boolean {
    return this.parsedRoles.includes(role);
  }
}
