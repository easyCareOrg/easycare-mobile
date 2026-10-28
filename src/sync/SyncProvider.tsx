import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import { syncManager } from '@/services/syncService';

const POLL_INTERVAL_MS = 30_000;

/** Mounted once: network, app lifecycle and database events share the same sync owner. */
export function SyncProvider({ children }: { children: ReactNode }) {
  const { phase } = useAuth();

  useEffect(() => {
    syncManager.setActive(AppState.currentState !== 'background');
    const unsubscribeNetwork = NetInfo.addEventListener((state) => {
      // LAN backends may be reachable without Internet access. Probe our own server in the manager.
      syncManager.setNetworkConnected(state.isConnected);
    });
    const appSubscription = AppState.addEventListener('change', (state) => {
      syncManager.setActive(state === 'active');
      if (state === 'active') {
        void NetInfo.fetch()
          .then((network) => syncManager.setNetworkConnected(network.isConnected))
          .catch(() => syncManager.setNetworkConnected(null));
      }
    });
    return () => {
      unsubscribeNetwork();
      appSubscription.remove();
      syncManager.stop();
    };
  }, []);

  useEffect(() => {
    if (phase !== 'authenticated') {
      if (phase !== 'closing') syncManager.stop();
      return;
    }
    const subscription = database
      .withChangesForTables(Object.keys(database.schema.tables))
      .subscribe((changes) => {
        if (changes?.some(({ record }) => record._raw._status !== 'synced')) {
          syncManager.notifyLocalChanges();
        }
      });
    syncManager.start();
    // Also detects backend recovery and changes from other devices without a network transition.
    const interval = setInterval(() => {
      syncManager.poll();
    }, POLL_INTERVAL_MS);
    return () => {
      subscription.unsubscribe();
      clearInterval(interval);
      syncManager.pause();
    };
  }, [phase]);

  return children;
}

export function useSyncStatus() {
  const snapshot = useSyncExternalStore(syncManager.subscribe, syncManager.getSnapshot);
  return { ...snapshot, retry: syncManager.requestSync };
}
