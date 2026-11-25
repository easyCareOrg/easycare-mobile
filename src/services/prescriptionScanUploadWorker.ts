import { Q } from '@nozbe/watermelondb';
import { File } from 'expo-file-system';
import {
  retryPrescriptionScan,
  uploadPrescriptionScanImage,
} from '@/api/endpoints/prescriptionScans';
import { isApiError } from '@/api/errors';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import { filterPrescriptionScansForDrain } from '@/domain/prescriptionScan';
import { isOnline } from '@/services/connectivity';
import { applyServerPrescriptionScanUpdate } from '@/services/prescriptionScanRealtime';
import { runSyncSafe, syncManager } from '@/services/syncService';

let drainInFlight: Promise<void> | null = null;
let redrainRequested = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = 1_500;
const INITIAL_RETRY_DELAY_MS = 1_500;
const MAX_RETRY_DELAY_MS = 15_000;

function isServerReachable(): boolean {
  return isOnline() || syncManager.getSnapshot().connection === 'online';
}

function clearRetryTimer(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetryDrain(): void {
  if (retryTimer) {
    return;
  }
  const delay = retryDelayMs;
  retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void drainPrescriptionScanUploads();
  }, delay);
}

/**
 * Drains local PENDING/UPLOADING/ERROR prescription scans: sync metadata, then multipart upload
 * (or retry API when a remote image already exists and failure is GROQ_ERROR).
 * Concurrent calls coalesce into a single in-flight drain.
 */
export function drainPrescriptionScanUploads(): Promise<void> {
  clearRetryTimer();
  if (drainInFlight) {
    redrainRequested = true;
    return drainInFlight;
  }

  drainInFlight = (async () => {
    try {
      do {
        redrainRequested = false;
        await drainOnce();
      } while (redrainRequested);
    } catch (error) {
      console.warn('[prescriptionScanUploadWorker] Drain failed', error);
    } finally {
      drainInFlight = null;
      if (redrainRequested) {
        void drainPrescriptionScanUploads();
      }
    }
  })();

  return drainInFlight;
}

async function drainOnce(): Promise<void> {
  const online = isServerReachable();
  const candidates = await database
    .get<PrescriptionScan>('prescription_scans')
    .query(
      Q.or(
        Q.and(
          Q.where('url_type', 'LOCAL'),
          Q.where('processing_status', Q.oneOf(['PENDING', 'UPLOADING', 'ERROR'])),
        ),
        Q.and(
          Q.where('url_type', 'REMOTE'),
          Q.where('processing_status', 'ERROR'),
          Q.where('failure_code', 'GROQ_ERROR'),
        ),
      ),
    )
    .fetch();

  const pending = filterPrescriptionScansForDrain(candidates, online);
  for (const record of pending) {
    if (!isServerReachable()) {
      return;
    }
    await processOne(record);
  }
}

async function ensureSynced(scanId: string): Promise<void> {
  const ok = await runSyncSafe();
  if (ok) {
    return;
  }
  const snapshotError = syncManager.getSnapshot().error;
  // Keep the word "sincronizar" so processOne treats this as retryable (PENDING), not hard ERROR.
  throw new Error(
    snapshotError
      ? `No se pudo sincronizar el escaneo ${scanId}: ${snapshotError}`
      : 'No se pudo sincronizar la receta con el servidor. Los cambios pendientes se conservan.',
  );
}

async function processOne(record: PrescriptionScan): Promise<void> {
  try {
    if (record.urlType === 'REMOTE' && record.failureCode === 'GROQ_ERROR') {
      // Push any local status tweaks, then ask the server to re-queue AI.
      await ensureSynced(record.id);
      const response = await retryPrescriptionScan(record.id);
      await applyServerPrescriptionScanUpdate(response, {
        localImagePath: record.localImagePath ?? undefined,
      });
      return;
    }

    const localUri = record.localImagePath || record.imageUrl;
    if (!localUri || !localFileExists(localUri)) {
      console.warn('[prescriptionScanUploadWorker] Missing local file for', record.id);
      await setProcessingStatus(record, 'ERROR');
      return;
    }

    // Keep PENDING until metadata exists server-side, then mark UPLOADING for the multipart.
    if (record.processingStatus === 'ERROR') {
      await setProcessingStatus(record, 'PENDING');
    }
    await ensureSynced(record.id);

    await setProcessingStatus(record, 'UPLOADING');

    const response = await uploadPrescriptionScanImage(record.id, localUri);
    await applyServerPrescriptionScanUpdate(response, { localImagePath: localUri });
    retryDelayMs = INITIAL_RETRY_DELAY_MS;
  } catch (error) {
    const detail = isApiError(error)
      ? `${error.message} (HTTP ${error.status ?? '?'})`
      : error instanceof Error
        ? error.message
        : String(error);
    console.warn('[prescriptionScanUploadWorker] Upload/retry failed for', record.id, detail);
    try {
      // Sync failures stay retryable as PENDING; hard failures become ERROR.
      const syncRelated =
        detail.toLowerCase().includes('sincroniz') || detail.toLowerCase().includes('sync');
      await setProcessingStatus(record, syncRelated ? 'PENDING' : 'ERROR');
      if (syncRelated && isServerReachable()) {
        scheduleRetryDrain();
      }
    } catch (statusError) {
      console.warn(
        '[prescriptionScanUploadWorker] Failed to update status',
        record.id,
        statusError,
      );
    }
  }
}

function localFileExists(uri: string): boolean {
  try {
    if (uri.startsWith('file://')) {
      return new File(uri).exists;
    }
    return true;
  } catch {
    return false;
  }
}

async function setProcessingStatus(
  record: PrescriptionScan,
  status: 'PENDING' | 'UPLOADING' | 'ERROR',
): Promise<void> {
  await writeLocal(async () => {
    await record.update((r) => {
      r.processingStatus = status;
    });
  });
}
