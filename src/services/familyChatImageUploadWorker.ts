import { Platform } from 'react-native';
import { Q } from '@nozbe/watermelondb';
import { Directory, File, Paths } from 'expo-file-system';
import {
  fetchFamilyMessageMediaUrl,
  uploadFamilyMessageImage,
  type FamilyMessageMediaResponse,
} from '@/api/endpoints/familyMessages';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { FamilyMessage } from '@/database/models/FamilyMessage';
import { isOnline } from '@/services/connectivity';
import { runSync } from '@/services/syncService';

let drainInFlight: Promise<void> | null = null;
let redrainRequested = false;
const cacheInFlightById = new Map<string, Promise<string | null>>();
const cacheFailedIds = new Set<string>();

function isHttpMediaUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function markCacheFailed(messageId: string, reason: string): void {
  if (cacheFailedIds.has(messageId)) {
    return;
  }
  cacheFailedIds.add(messageId);
  console.warn(`[familyChatImageWorker] Skipping cache for ${messageId}: ${reason}`);
}

/**
 * Drains local family-chat image messages: sync metadata, then multipart upload.
 * Concurrent calls coalesce into a single in-flight drain.
 */
export function drainFamilyChatImageUploads(): Promise<void> {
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
      console.warn('[familyChatImageWorker] Drain failed', error);
    } finally {
      drainInFlight = null;
      if (redrainRequested) {
        void drainFamilyChatImageUploads();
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
    .get<FamilyMessage>('family_messages')
    .query(Q.where('content_type', 'image'), Q.where('media_url_type', 'LOCAL'))
    .fetch();

  for (const record of pending) {
    if (!isOnline()) {
      return;
    }
    await uploadOne(record);
  }

  const recentRemote = await database
    .get<FamilyMessage>('family_messages')
    .query(
      Q.where('content_type', 'image'),
      Q.where('media_url_type', 'REMOTE'),
      Q.sortBy('created_at', Q.desc),
      Q.take(20),
    )
    .fetch();

  for (const record of recentRemote) {
    if (!isOnline()) {
      return;
    }
    if (cacheFailedIds.has(record.id)) {
      continue;
    }
    if (!record.localMediaPath || !localFileExists(record.localMediaPath)) {
      await resolveAndCacheFamilyChatImage(record.id);
    }
  }
}

async function uploadOne(record: FamilyMessage): Promise<void> {
  const localUri = record.localMediaPath || record.mediaUrl;

  try {
    if (!localUri || !localFileExists(localUri)) {
      console.warn('[familyChatImageWorker] Missing local file for', record.id);
      return;
    }

    await runSync();

    const response = await uploadFamilyMessageImage(record.id, localUri);
    await applyServerFamilyMessageMediaUpdate(response, { localMediaPath: localUri });
  } catch (error) {
    console.warn('[familyChatImageWorker] Upload failed for', record.id, error);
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

/**
 * Applies a server media upload response without dirtying a synced record for push.
 */
export async function applyServerFamilyMessageMediaUpdate(
  payload: FamilyMessageMediaResponse,
  options?: { localMediaPath?: string },
): Promise<boolean> {
  const matches = await database
    .get<FamilyMessage>('family_messages')
    .query(Q.where('id', payload.id))
    .fetch();
  const record = matches[0];
  if (!record) {
    return false;
  }

  await writeLocal(async () => {
    await record.update((r) => {
      const wasSynced = r._raw._status === 'synced';
      const prevChanged = r._raw._changed;
      r.mediaUrl = payload.mediaUrl;
      r.mediaUrlType = payload.mediaUrlType ?? 'REMOTE';
      if (options?.localMediaPath) {
        r.localMediaPath = options.localMediaPath;
      }
      if (wasSynced) {
        r._raw._status = 'synced';
        r._raw._changed = prevChanged;
      }
    });
  });
  return true;
}

/**
 * Resolves a remote image URL and caches the file on device (`local_media_path`)
 * so subsequent views work offline.
 */
export function resolveAndCacheFamilyChatImage(messageId: string): Promise<string | null> {
  if (cacheFailedIds.has(messageId)) {
    return Promise.resolve(null);
  }

  const existing = cacheInFlightById.get(messageId);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const matches = await database
        .get<FamilyMessage>('family_messages')
        .query(Q.where('id', messageId))
        .fetch();
      const record = matches[0] ?? null;

      if (record?.localMediaPath && localFileExists(record.localMediaPath)) {
        return record.localMediaPath;
      }

      if (record?.mediaUrl && !isHttpMediaUrl(record.mediaUrl)) {
        markCacheFailed(messageId, 'placeholder URL (no remote file)');
        return null;
      }

      if (!isOnline()) {
        return record?.mediaUrl && isHttpMediaUrl(record.mediaUrl) ? record.mediaUrl : null;
      }

      let signedUrl: string;
      try {
        signedUrl = await fetchFamilyMessageMediaUrl(messageId);
      } catch (fetchErr) {
        if (record?.mediaUrl && isHttpMediaUrl(record.mediaUrl)) {
          signedUrl = record.mediaUrl;
        } else {
          markCacheFailed(
            messageId,
            fetchErr instanceof Error ? fetchErr.message : 'media URL unavailable',
          );
          return null;
        }
      }

      if (!signedUrl || !isHttpMediaUrl(signedUrl)) {
        markCacheFailed(messageId, 'non-HTTP media URL');
        return null;
      }

      if (Platform.OS === 'web') {
        return signedUrl;
      }

      const imageDir = new Directory(Paths.document, 'family-chat-images');
      if (!imageDir.exists) {
        imageDir.create({ intermediates: true, idempotent: true });
      }

      const extension = guessExtension(signedUrl);
      const targetFile = new File(imageDir, `chat-image-${messageId}.${extension}`);
      try {
        const downloaded = await File.downloadFileAsync(signedUrl, targetFile, {
          idempotent: true,
        });
        if (record && downloaded.uri) {
          await writeLocal(async () => {
            await record.update((r) => {
              const wasSynced = r._raw._status === 'synced';
              const prevChanged = r._raw._changed;
              r.localMediaPath = downloaded.uri;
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
          messageId,
          downloadErr instanceof Error ? downloadErr.message : 'download failed',
        );
        try {
          if (targetFile.exists) {
            targetFile.delete();
          }
        } catch {
          // Ignore cleanup errors
        }
        return signedUrl;
      }
    } catch (err) {
      markCacheFailed(messageId, err instanceof Error ? err.message : 'resolve failed');
      return null;
    } finally {
      cacheInFlightById.delete(messageId);
    }
  })();

  cacheInFlightById.set(messageId, task);
  return task;
}

function guessExtension(url: string): string {
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  if (path.endsWith('.png')) return 'png';
  if (path.endsWith('.webp')) return 'webp';
  if (path.endsWith('.gif')) return 'gif';
  return 'jpg';
}

/** Prefer local cache, then signed media_url, otherwise resolve+cache. */
export async function resolveFamilyChatImageUri(message: FamilyMessage): Promise<string | null> {
  if (message.localMediaPath && localFileExists(message.localMediaPath)) {
    return message.localMediaPath;
  }
  if (message.mediaUrl && isHttpMediaUrl(message.mediaUrl)) {
    void resolveAndCacheFamilyChatImage(message.id);
    return message.mediaUrl;
  }
  if (message.mediaUrlType === 'REMOTE') {
    return resolveAndCacheFamilyChatImage(message.id);
  }
  return message.localMediaPath;
}
