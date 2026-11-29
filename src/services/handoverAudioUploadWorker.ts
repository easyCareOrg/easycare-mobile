import { Platform } from 'react-native';
import { Q } from '@nozbe/watermelondb';
import { Directory, File, Paths } from 'expo-file-system';
import { fetchHandoverAudioPlaybackUrl, uploadHandoverAudio } from '@/api/endpoints/handoverAudios';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { HandoverAudio } from '@/database/models/HandoverAudio';
import { isOnline } from '@/services/connectivity';
import { applyServerHandoverAudioUpdate } from '@/services/handoverAudioRealtime';
import { runSync } from '@/services/syncService';

let drainInFlight: Promise<void> | null = null;
let redrainRequested = false;
const cacheInFlightById = new Map<string, Promise<string | null>>();
/** Session-level: skip re-fetch/cache attempts that already failed (e.g. seed placeholders). */
const cacheFailedIds = new Set<string>();

const SEED_PLACEHOLDER_HOSTS = new Set([
  'storage.easycare.com',
  'example.com',
  'example.org',
  'example.net',
]);

function isHttpPlaybackUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function isSeedPlaceholderUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return true;
  }
  if (!isHttpPlaybackUrl(trimmed)) {
    return true;
  }
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return SEED_PLACEHOLDER_HOSTS.has(host);
  } catch {
    return false;
  }
}

function markCacheFailed(audioId: string, reason: string, { silent = false } = {}): void {
  if (cacheFailedIds.has(audioId)) {
    return;
  }
  cacheFailedIds.add(audioId);
  if (!silent) {
    console.warn(`[handoverUploadWorker] Skipping cache for ${audioId}: ${reason}`);
  }
}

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

  const recentRemote = await database
    .get<HandoverAudio>('handover_audios')
    .query(Q.where('url_type', 'REMOTE'), Q.sortBy('recorded_at', Q.desc), Q.take(5))
    .fetch();

  for (const record of recentRemote) {
    if (!isOnline()) {
      return;
    }
    if (cacheFailedIds.has(record.id)) {
      continue;
    }
    if (record.audioUrl && isSeedPlaceholderUrl(record.audioUrl)) {
      markCacheFailed(record.id, 'seed/placeholder URL (no remote file)', { silent: true });
      continue;
    }
    if (!record.localAudioPath || !localFileExists(record.localAudioPath)) {
      await resolveAndCacheHandoverAudio(record.id);
    }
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

    await applyServerHandoverAudioUpdate(response, { localAudioPath: localUri });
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
  await writeLocal(async () => {
    await record.update((r) => {
      r.processingStatus = status;
    });
  });
}

/**
 * Resolves a remote handover audio playback URL and caches the audio file on device
 * (`local_audio_path`) so subsequent plays work 100% offline.
 * Returns a playable URI (`file://` when cached, or signed `https://` fallback), or `null` if offline/unreachable.
 */
export function resolveAndCacheHandoverAudio(audioId: string): Promise<string | null> {
  if (cacheFailedIds.has(audioId)) {
    return Promise.resolve(null);
  }

  const existing = cacheInFlightById.get(audioId);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const matches = await database
        .get<HandoverAudio>('handover_audios')
        .query(Q.where('id', audioId))
        .fetch();
      const record = matches[0] ?? null;

      if (record?.localAudioPath && localFileExists(record.localAudioPath)) {
        return record.localAudioPath;
      }

      if (record?.audioUrl && isSeedPlaceholderUrl(record.audioUrl)) {
        markCacheFailed(audioId, 'seed/placeholder URL (no remote file)', { silent: true });
        return null;
      }

      if (!isOnline()) {
        return null;
      }

      let signedUrl: string;
      try {
        signedUrl = await fetchHandoverAudioPlaybackUrl(audioId);
      } catch (fetchErr) {
        markCacheFailed(
          audioId,
          fetchErr instanceof Error ? fetchErr.message : 'playback URL unavailable',
        );
        return null;
      }
      if (!signedUrl) {
        markCacheFailed(audioId, 'empty playback URL');
        return null;
      }
      if (isSeedPlaceholderUrl(signedUrl)) {
        markCacheFailed(audioId, 'seed/placeholder playback URL', { silent: true });
        return null;
      }

      if (Platform.OS === 'web') {
        return signedUrl;
      }

      const audioDir = new Directory(Paths.document, 'handover-audios');
      if (!audioDir.exists) {
        audioDir.create({ intermediates: true, idempotent: true });
      }

      const targetFile = new File(audioDir, `handover-cache-${audioId}.m4a`);
      try {
        const downloaded = await File.downloadFileAsync(signedUrl, targetFile, {
          idempotent: true,
        });
        if (record && downloaded.uri) {
          await writeLocal(async () => {
            await record.update((r) => {
              const wasSynced = r._raw._status === 'synced';
              const prevChanged = r._raw._changed;
              r.localAudioPath = downloaded.uri;
              if (wasSynced) {
                r._raw._status = 'synced';
                r._raw._changed = prevChanged;
              }
            });
          });
        }
        return downloaded.uri || signedUrl;
      } catch (downloadErr) {
        markCacheFailed(
          audioId,
          downloadErr instanceof Error ? downloadErr.message : 'download failed',
        );
        try {
          if (targetFile.exists) {
            targetFile.delete();
          }
        } catch {
          // Ignore cleanup errors
        }
        // Do not return an unreachable HTTPS URL for seed/dead hosts — avoids repeat spam.
        return null;
      }
    } catch (err) {
      markCacheFailed(audioId, err instanceof Error ? err.message : 'resolve failed');
      return null;
    } finally {
      cacheInFlightById.delete(audioId);
    }
  })();

  cacheInFlightById.set(audioId, task);
  return task;
}
