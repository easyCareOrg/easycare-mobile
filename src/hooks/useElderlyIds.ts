import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { observeElderlyIds } from '@/database/scope';

/**
 * Elderly ids the signed-in user may see, as a stable key ("id1,id2"; "" when
 * there are none; null while loading). Every routine/task query must be
 * filtered by these ids — use `idsFromScopeKey`.
 */
export function useElderlyScopeKey(): string | null {
  const { user, phase, isLoggingOut } = useAuth();
  const [state, setState] = useState<{ userId: string; key: string } | null>(null);

  useEffect(() => {
    if (!user || phase !== 'authenticated' || isLoggingOut) {
      return undefined;
    }
    return observeElderlyIds(user, (ids) => setState({ userId: user.userId, key: ids.join(',') }));
  }, [user, phase, isLoggingOut]);

  // Ignore results from a previous session until the new subscription emits.
  return state && user && phase === 'authenticated' && !isLoggingOut && state.userId === user.userId
    ? state.key
    : null;
}

export function idsFromScopeKey(key: string | null): string[] {
  return key ? key.split(',') : [];
}
