import { Q } from '@nozbe/watermelondb';
import { File } from 'expo-file-system';
import { discardPrescriptionScan as discardPrescriptionScanApi } from '@/api/endpoints/prescriptionScans';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import type {
  PrescriptionScan,
  PrescriptionScanProcessingStatus,
} from '../models/PrescriptionScan';
import { isOnline } from '@/services/connectivity';

const LOCAL_IMAGE_PLACEHOLDER = 'pending://local';

export async function createPrescriptionScan(params: {
  id: string;
  elderlyId: string;
  coordinatorId: string;
  localUri: string;
}): Promise<PrescriptionScan> {
  const localUri = params.localUri.trim();
  if (!localUri) {
    throw new Error('La imagen es obligatoria.');
  }

  return writeLocal(async () => {
    const collection = database.get<PrescriptionScan>('prescription_scans');
    const [existing] = await collection.query(Q.where('id', params.id)).fetch();
    if (existing) {
      return existing;
    }
    return collection.create((record) => {
      record._raw.id = params.id;
      record.elderlyId = params.elderlyId;
      record.coordinatorId = params.coordinatorId;
      record.imageUrl = LOCAL_IMAGE_PLACEHOLDER;
      record.localImagePath = localUri;
      record.urlType = 'LOCAL';
      record.processingStatus = 'PENDING';
      record.failureCode = null;
      record.failureMessage = null;
      record.scannedAt = new Date();
    });
  });
}

export function observeScansForElderly(elderlyId: string) {
  return database
    .get<PrescriptionScan>('prescription_scans')
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('scanned_at', Q.desc))
    .observeWithColumns([
      'processing_status',
      'url_type',
      'failure_code',
      'failure_message',
      'local_image_path',
      'image_url',
    ]);
}

export async function setProcessingStatus(
  scan: PrescriptionScan,
  status: PrescriptionScanProcessingStatus,
): Promise<void> {
  await writeLocal(async () => {
    await scan.update((record) => {
      record.processingStatus = status;
    });
  });
}

/**
 * Replaces the local image (e.g. after UNREADABLE) and resets the scan to PENDING/LOCAL
 * so the upload worker can re-upload and re-run AI.
 */
export async function replacePrescriptionScanLocalImage(
  scan: PrescriptionScan,
  localUri: string,
): Promise<void> {
  const nextUri = localUri.trim();
  if (!nextUri) {
    throw new Error('La imagen es obligatoria.');
  }

  const previousPath = scan.localImagePath;
  if (previousPath?.startsWith('file://') && previousPath !== nextUri) {
    try {
      const file = new File(previousPath);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Best-effort cleanup of the previous local file
    }
  }

  await writeLocal(async () => {
    await scan.update((record) => {
      record.localImagePath = nextUri;
      record.imageUrl = LOCAL_IMAGE_PLACEHOLDER;
      record.urlType = 'LOCAL';
      record.processingStatus = 'PENDING';
      record.failureCode = null;
      record.failureMessage = null;
      record.scannedAt = new Date();
    });
  });
}

export async function deleteLocalImageBestEffort(scan: PrescriptionScan): Promise<void> {
  const path = scan.localImagePath;
  if (path?.startsWith('file://')) {
    try {
      const file = new File(path);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Best-effort cleanup
    }
  }
  try {
    await writeLocal(async () => {
      await scan.update((record) => {
        const wasSynced = record._raw._status === 'synced';
        const prevChanged = record._raw._changed;
        record.localImagePath = null;
        if (wasSynced) {
          record._raw._status = 'synced';
          record._raw._changed = prevChanged;
        }
      });
    });
  } catch {
    // Ignore
  }
}

/** Soft-delete locally and ask the server to discard remote image when online. */
export async function discardPrescriptionScanLocally(scan: PrescriptionScan): Promise<void> {
  await deleteLocalImageBestEffort(scan);
  if (isOnline()) {
    try {
      await discardPrescriptionScanApi(scan.id);
    } catch (error) {
      console.warn('[prescriptionScans] discard API failed', scan.id, error);
    }
  }
  await writeLocal(async () => {
    await scan.markAsDeleted();
  });
}
