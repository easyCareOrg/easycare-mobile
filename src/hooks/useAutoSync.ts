import { useEffect } from 'react';
import { AppState } from 'react-native';
import { hasUnsyncedChanges } from '@nozbe/watermelondb/sync';
import { database } from '@/database';
import { runSyncSafe } from '@/services/syncService';

const RETRY_INTERVAL_MS = 30_000;

async function pushPendingChanges(): Promise<void> {
  if (await hasUnsyncedChanges({ database })) {
    await runSyncSafe();
  }
}

/**
 * Reintenta subir los cambios hechos sin conexión cada cierto tiempo y al volver a primer plano.
 * Sin una librería de estado de red, el reintento periódico es lo que detecta que ha vuelto.
 */
export function useAutoSync(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const interval = setInterval(() => void pushPendingChanges(), RETRY_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void runSyncSafe();
      }
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [enabled]);
}
