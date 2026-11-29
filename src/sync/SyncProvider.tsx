import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import { observeElderlyIds } from '@/database/scope';
import { setTableSyncScopeProvider } from '@/database/sync';
import type { HandoverAudio } from '@/database/models/HandoverAudio';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import { handoverAudioSseClient } from '@/services/handoverAudioRealtime';
import { drainFamilyChatImageUploads } from '@/services/familyChatImageUploadWorker';
import { drainHandoverAudioUploads } from '@/services/handoverAudioUploadWorker';
import { drainLogbookAttachmentUploads } from '@/services/logbookAttachmentWorker';
import { prescriptionScanSseClient } from '@/services/prescriptionScanRealtime';
import { drainPrescriptionScanUploads } from '@/services/prescriptionScanUploadWorker';
import { syncManager } from '@/services/syncService';

const POLL_INTERVAL_MS = 30_000;
const PROCESSING_FALLBACK_POLL_MS = 4_000;

/** Mounted once: network, app lifecycle and database events share the same sync owner. */
export function SyncProvider({ children }: { children: ReactNode }) {
  const { phase, user } = useAuth();

  useEffect(() => {
    if (phase !== 'authenticated' || !user) {
      setTableSyncScopeProvider(null);
      return undefined;
    }
    let elderlyIds: string[] = [];
    const userId = user.userId;
    const stopScope = observeElderlyIds(user, (ids) => {
      elderlyIds = ids;
    });
    setTableSyncScopeProvider(() =>
      elderlyIds.length > 0 ? { userId, elderlyIds: [...elderlyIds] } : null,
    );
    return () => {
      stopScope();
      setTableSyncScopeProvider(null);
    };
  }, [phase, user]);

  useEffect(() => {
    const isActive = AppState.currentState !== 'background';
    syncManager.setActive(isActive);
    handoverAudioSseClient.setActive(isActive);
    prescriptionScanSseClient.setActive(isActive);
    const unsubscribeNetwork = NetInfo.addEventListener((state) => {
      // LAN backends may be reachable without Internet access. Probe our own server in the manager.
      syncManager.setNetworkConnected(state.isConnected);
      handoverAudioSseClient.setNetworkConnected(state.isConnected);
      prescriptionScanSseClient.setNetworkConnected(state.isConnected);
      if (state.isConnected) {
        void drainLogbookAttachmentUploads();
      }
    });
    const appSubscription = AppState.addEventListener('change', (state) => {
      const fg = state === 'active';
      syncManager.setActive(fg);
      handoverAudioSseClient.setActive(fg);
      prescriptionScanSseClient.setActive(fg);
      if (fg) {
        void NetInfo.fetch()
          .then((network) => {
            syncManager.setNetworkConnected(network.isConnected);
            handoverAudioSseClient.setNetworkConnected(network.isConnected);
            prescriptionScanSseClient.setNetworkConnected(network.isConnected);
          })
          .catch(() => {
            syncManager.setNetworkConnected(null);
            handoverAudioSseClient.setNetworkConnected(null);
            prescriptionScanSseClient.setNetworkConnected(null);
          });
        void drainHandoverAudioUploads();
        void drainFamilyChatImageUploads();
        void drainPrescriptionScanUploads();
        void drainLogbookAttachmentUploads();
      }
    });
    return () => {
      unsubscribeNetwork();
      appSubscription.remove();
      handoverAudioSseClient.stop();
      prescriptionScanSseClient.stop();
      syncManager.stop();
    };
  }, []);

  useEffect(() => {
    if (phase !== 'authenticated') {
      handoverAudioSseClient.stop();
      prescriptionScanSseClient.stop();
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

    let processingTimer: ReturnType<typeof setInterval> | null = null;
    let handoverInFlight = 0;
    let scanInFlight = 0;
    const syncProcessingTimer = () => {
      const total = handoverInFlight + scanInFlight;
      if (total > 0 && !processingTimer) {
        processingTimer = setInterval(() => {
          syncManager.poll();
        }, PROCESSING_FALLBACK_POLL_MS);
      } else if (total === 0 && processingTimer) {
        clearInterval(processingTimer);
        processingTimer = null;
      }
    };

    const processingSubscription = database
      .get<HandoverAudio>('handover_audios')
      .query(Q.where('processing_status', Q.oneOf(['UPLOADED', 'PROCESSING', 'EXTRACTING'])))
      .observeCount(false)
      .subscribe((inFlightCount) => {
        handoverInFlight = inFlightCount;
        syncProcessingTimer();
      });

    const scanProcessingSubscription = database
      .get<PrescriptionScan>('prescription_scans')
      .query(Q.where('processing_status', Q.oneOf(['UPLOADED', 'PROCESSING', 'EXTRACTING'])))
      .observeCount(false)
      .subscribe((inFlightCount) => {
        scanInFlight = inFlightCount;
        syncProcessingTimer();
      });

    syncManager.start();
    handoverAudioSseClient.start();
    prescriptionScanSseClient.start();
    // Resume pending local audio / chat-image / prescription-scan / logbook-attachment uploads after session restore / login.
    void drainHandoverAudioUploads();
    void drainFamilyChatImageUploads();
    void drainPrescriptionScanUploads();
    void drainLogbookAttachmentUploads();
    // Also detects backend recovery and changes from other devices without a network transition.
    const interval = setInterval(() => {
      syncManager.poll();
    }, POLL_INTERVAL_MS);
    return () => {
      subscription.unsubscribe();
      processingSubscription.unsubscribe();
      scanProcessingSubscription.unsubscribe();
      if (processingTimer) {
        clearInterval(processingTimer);
      }
      clearInterval(interval);
      handoverAudioSseClient.stop();
      prescriptionScanSseClient.stop();
      syncManager.pause();
    };
  }, [phase]);

  return children;
}

export function useSyncStatus() {
  const snapshot = useSyncExternalStore(syncManager.subscribe, syncManager.getSnapshot);
  return { ...snapshot, retry: syncManager.requestSync };
}
