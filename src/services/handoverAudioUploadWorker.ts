import { Q } from '@nozbe/watermelondb';
import { File } from 'expo-file-system';
import { uploadHandoverAudio } from '@/api/endpoints/handoverAudios';
import { database } from '@/database';
import type { HandoverAudio } from '@/database/models/HandoverAudio';
import { isOnline } from '@/services/connectivity';
import { runSync, runSyncSafe } from '@/services/syncService';

let drainInFlight: Promise<void> | null = null;
let redrainRequested = false;

/**
 * Drains local PENDING/UPLOADING/ERROR handover audios: sync metadata, then multipart upload.
 * Concurrent calls coalesce into a single in-flight drain and request a re-drain so
 * records created while a drain is running are not skipped.
 *
 * After a successful upload the device file is kept in `local_audio_path` for offline playback.
 */
export function drainHandoverAudioUploads(): Promise<void> {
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
      console.warn('[handoverUploadWorker] Drain failed', error);
    } finally {
      drainInFlight = null;
      if (redrainRequested) {
        void drainHandoverAudioUploads();
      }
    }
  })();

  return drainInFlight;
}

async function drainOnce(): Promise<void> {
  if (!isOnline()) {
    return;
  }

  const pending = await database
    .get<HandoverAudio>('handover_audios')
    .query(
      Q.where('url_type', 'LOCAL'),
      // UPLOADING is retried after crashes / interrupted uploads.
      Q.where('processing_status', Q.oneOf(['PENDING', 'UPLOADING', 'ERROR'])),
    )
    .fetch();

  for (const record of pending) {
    if (!isOnline()) {
      return;
    }
    await uploadOne(record);
  }
}

async function uploadOne(record: HandoverAudio): Promise<void> {
  const localUri = record.localAudioPath || record.audioUrl;

  try {
    if (!localUri || !localFileExists(localUri)) {
      console.warn('[handoverUploadWorker] Missing local file for', record.id);
      await setProcessingStatus(record, 'ERROR');
      return;
    }

    await setProcessingStatus(record, 'UPLOADING');

    // Metadata row must exist server-side before multipart upload.
    await runSync();

    const response = await uploadHandoverAudio(record.id, localUri);

    await database.write(async () => {
      await record.update((r) => {
        // Keep the device file for offline playback on this phone.
        r.localAudioPath = localUri;
        r.audioUrl = response.audioUrl;
        r.urlType = response.urlType;
        r.processingStatus = response.processingStatus;
        if (response.transcriptionText != null) {
          r.transcriptionText = response.transcriptionText;
        }
      });
    });

    await runSyncSafe();
  } catch (error) {
    console.warn('[handoverUploadWorker] Upload failed for', record.id, error);
    try {
      await setProcessingStatus(record, 'ERROR');
    } catch (statusError) {
      console.warn('[handoverUploadWorker] Failed to mark ERROR', record.id, statusError);
    }
  }
}

function localFileExists(uri: string): boolean {
  try {
    if (uri.startsWith('file://')) {
      return new File(uri).exists;
    }
    // Non-file URIs (e.g. web blob) — let the upload attempt decide.
    return true;
  } catch {
    return false;
  }
}

async function setProcessingStatus(
  record: HandoverAudio,
  status: 'UPLOADING' | 'ERROR',
): Promise<void> {
  await database.write(async () => {
    await record.update((r) => {
      r.processingStatus = status;
    });
  });
}
