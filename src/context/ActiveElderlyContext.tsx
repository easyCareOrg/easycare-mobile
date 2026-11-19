import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { setLocalWriteContext } from '@/database/localWrites';
import { type ElderlyMembershipScope, observeElderlyMemberships } from '@/database/scope';
import { isElderlyOnlyRoles, isElderlyRole } from '@/domain/roles';

export interface ActiveElderlyContextType {
  /** Currently selected elderly ID, or null if the user has no active memberships. */
  activeElderlyId: string | null;
  /** Switch the active elderly context. No-op for exclusive ELDERLY profiles. */
  setActiveElderlyId: (elderlyId: string | null) => void;
  /** All elderly IDs the signed-in user has active membership for. */
  availableElderlyIds: string[];
  /** Active memberships of the signed-in user with their contextual roles per elderly. */
  memberships: ElderlyMembershipScope[];
  /** Roles granted to the user on the active elderly person. */
  roles: Role[];
  /** True if the user has the FAMILY_COORDINATOR role on the active elderly person. */
  canCoordinate: boolean;
  /** True if the user has the CAREGIVER role on the active elderly person. */
  canCaregive: boolean;
  /** True when the signed-in account is the adult-mayor profile for its only membership. */
  isElderlyProfile: boolean;
  /**
   * Backward-compatible single role derived from the active membership
   * (prefers FAMILY_COORDINATOR when both roles are present, falls back to user.role).
   */
  effectiveRole: Role | null;
  /** True while the initial membership observation for the current user is loading. */
  isLoading: boolean;
}

const ActiveElderlyContext = createContext<ActiveElderlyContextType | undefined>(undefined);

export function ActiveElderlyProvider({ children }: { children: React.ReactNode }) {
  const { user, phase, isLoggingOut } = useAuth();
  const [loadedState, setLoadedState] = useState<{
    userId: string;
    memberships: ElderlyMembershipScope[];
  } | null>(null);
  const [selectedByUser, setSelectedByUser] = useState<{
    userId: string;
    elderlyId: string | null;
  } | null>(null);

  useEffect(() => {
    if (!user || phase !== 'authenticated' || isLoggingOut) {
      return undefined;
    }
    return observeElderlyMemberships(user, (memberships) => {
      setLoadedState({ userId: user.userId, memberships });
    });
  }, [user, phase, isLoggingOut]);

  const currentMemberships = useMemo(() => {
    if (
      !user ||
      phase !== 'authenticated' ||
      isLoggingOut ||
      !loadedState ||
      loadedState.userId !== user.userId
    ) {
      return [];
    }
    return loadedState.memberships;
  }, [user, phase, isLoggingOut, loadedState]);

  const isLoading = Boolean(
    user &&
    phase === 'authenticated' &&
    !isLoggingOut &&
    (!loadedState || loadedState.userId !== user.userId),
  );

  const isElderlyProfile = useMemo(() => {
    if (!user) {
      return false;
    }
    if (isElderlyRole(user.role)) {
      return true;
    }
    if (currentMemberships.length === 0) {
      return false;
    }
    return currentMemberships.every((membership) => isElderlyOnlyRoles(membership.roles));
  }, [user, currentMemberships]);

  const scopedMemberships = useMemo(() => {
    if (!isElderlyProfile) {
      return currentMemberships;
    }
    // Exactly one exclusive ELDERLY membership; never invent a ficha when 0 or >1.
    const elderlyOnly = currentMemberships.filter((membership) =>
      isElderlyOnlyRoles(membership.roles),
    );
    return elderlyOnly.length === 1 ? elderlyOnly : [];
  }, [currentMemberships, isElderlyProfile]);

  const availableElderlyIds = useMemo(
    () => scopedMemberships.map((membership) => membership.elderlyId),
    [scopedMemberships],
  );

  const activeElderlyId = useMemo(() => {
    if (!user || availableElderlyIds.length === 0) {
      return null;
    }
    if (isElderlyProfile) {
      return availableElderlyIds.length === 1 ? availableElderlyIds[0] : null;
    }
    const manualId =
      selectedByUser && selectedByUser.userId === user.userId ? selectedByUser.elderlyId : null;
    if (manualId && availableElderlyIds.includes(manualId)) {
      return manualId;
    }
    return availableElderlyIds[0] ?? null;
  }, [user, availableElderlyIds, selectedByUser, isElderlyProfile]);

  const setActiveElderlyId = useCallback(
    (elderlyId: string | null) => {
      if (!user || isElderlyProfile) {
        return;
      }
      setSelectedByUser({ userId: user.userId, elderlyId });
    },
    [user, isElderlyProfile],
  );

  const roles = useMemo<Role[]>(() => {
    if (!user) {
      return [];
    }
    if (!activeElderlyId) {
      return user.role ? [user.role] : [];
    }
    const found = scopedMemberships.find((membership) => membership.elderlyId === activeElderlyId);
    if (found && found.roles.length > 0) {
      return found.roles;
    }
    return user.role ? [user.role] : [];
  }, [user, activeElderlyId, scopedMemberships]);

  const canCoordinate = !isElderlyProfile && roles.includes('FAMILY_COORDINATOR');
  const canCaregive = !isElderlyProfile && roles.includes('CAREGIVER');

  const effectiveRole: Role | null = useMemo(() => {
    if (!user) {
      return null;
    }
    if (isElderlyProfile || roles.includes('ELDERLY')) {
      return 'ELDERLY';
    }
    if (canCoordinate) {
      return 'FAMILY_COORDINATOR';
    }
    if (canCaregive) {
      return 'CAREGIVER';
    }
    return user.role;
  }, [user, isElderlyProfile, roles, canCoordinate, canCaregive]);

  // Depend on userId scalar, not the AuthUser object: refresh/profile updates replace `user`
  // with the same id and must not cleanup→null→republish (that bumps contextGeneration).
  const userId = user?.userId ?? null;
  useLayoutEffect(() => {
    if (!userId || phase !== 'authenticated' || isLoggingOut || !activeElderlyId) {
      setLocalWriteContext(null);
      return;
    }
    setLocalWriteContext({ userId, elderlyId: activeElderlyId });
    return () => setLocalWriteContext(null);
  }, [userId, phase, isLoggingOut, activeElderlyId]);

  const value = useMemo<ActiveElderlyContextType>(
    () => ({
      activeElderlyId,
      setActiveElderlyId,
      availableElderlyIds,
      memberships: scopedMemberships,
      roles,
      canCoordinate,
      canCaregive,
      isElderlyProfile,
      effectiveRole,
      isLoading,
    }),
    [
      activeElderlyId,
      setActiveElderlyId,
      availableElderlyIds,
      scopedMemberships,
      roles,
      canCoordinate,
      canCaregive,
      isElderlyProfile,
      effectiveRole,
      isLoading,
    ],
  );

  return <ActiveElderlyContext.Provider value={value}>{children}</ActiveElderlyContext.Provider>;
}

export function useActiveElderly(): ActiveElderlyContextType {
  const context = useContext(ActiveElderlyContext);
  if (context === undefined) {
    throw new Error('useActiveElderly must be used within an ActiveElderlyProvider');
  }
  return context;
}

/**
 * Safe hook variant for data hooks that may run inside or outside ActiveElderlyProvider.
 */
export function useOptionalActiveElderly(): ActiveElderlyContextType | undefined {
  return useContext(ActiveElderlyContext);
}

export function useCurrentElderlyPermissions() {
  const {
    activeElderlyId,
    roles,
    canCoordinate,
    canCaregive,
    isElderlyProfile,
    effectiveRole,
    isLoading,
  } = useActiveElderly();
  return {
    activeElderlyId,
    roles,
    canCoordinate,
    canCaregive,
    isElderlyProfile,
    effectiveRole,
    isLoading,
  };
}
