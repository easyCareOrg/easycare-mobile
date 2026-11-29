import { Model } from '@nozbe/watermelondb';
import { date, field, readonly, writer } from '@nozbe/watermelondb/decorators';
import type { Role } from '@/api/types';
import { isRole } from '@/domain/roles';
import { t } from '@/i18n/core';

export type MembershipStatus = 'ACTIVE' | 'INACTIVE' | 'REVOKED';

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
        return Array.from(new Set(parsed.filter((item): item is Role => isRole(item))));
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
          .filter((token): token is Role => isRole(token)),
      ),
    );
  }

  /** Canonical JSON serialization matching backend `CareMembership.serializeRoles`. */
  static serializeRoles(roles: Iterable<Role>): string {
    const normalized = Array.from(new Set(roles))
      .filter((role): role is Role => isRole(role))
      .sort((a, b) => a.localeCompare(b));
    return JSON.stringify(normalized);
  }

  static formatRolesLabel(roles: readonly Role[]): string {
    if (roles.includes('ELDERLY') && roles.every((role) => role === 'ELDERLY')) {
      return t('careCircle:roles.elderly');
    }
    const hasCoordinator = roles.includes('FAMILY_COORDINATOR');
    const hasCaregiver = roles.includes('CAREGIVER');
    if (hasCoordinator && hasCaregiver) {
      return t('careCircle:roles.coordinatorAndCaregiver');
    }
    if (hasCoordinator) {
      return t('careCircle:roles.familyCoordinator');
    }
    if (hasCaregiver) {
      return t('careCircle:roles.caregiverInclusive');
    }
    if (roles.includes('ELDERLY')) {
      return t('careCircle:roles.elderly');
    }
    return t('careCircle:roles.none');
  }

  get parsedRoles(): Role[] {
    return CareMembership.parseRoles(this.roles);
  }

  hasRole(role: Role): boolean {
    return this.parsedRoles.includes(role);
  }

  @writer async updateRoles(newRoles: Role[]): Promise<void> {
    const serialized = CareMembership.serializeRoles(newRoles);
    if (serialized === '[]') {
      throw new Error(t('careCircle:errors.roleRequired'));
    }
    await this.update((record) => {
      record.roles = serialized;
      record.status = 'ACTIVE';
    });
  }

  @writer async updateStatus(nextStatus: MembershipStatus): Promise<void> {
    await this.update((record) => {
      record.status = nextStatus;
    });
  }

  @writer async revokeMembership(): Promise<void> {
    await this.update((record) => {
      record.status = 'REVOKED';
    });
  }
}
