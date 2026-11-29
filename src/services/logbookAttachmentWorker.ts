import { Platform } from 'react-native';
import { Q } from '@nozbe/watermelondb';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import {
  fetchLogbookAttachmentDownloadUrl,
  uploadLogbookAttachment,
  type LogbookAttachmentApiResponse,
} from '@/api/endpoints/logbookAttachments';
import { isApiError } from '@/api/errors';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type {
  LogbookAttachment,
  LogbookAttachmentUploadStatus,
} from '@/database/models/LogbookAttachment';
import {
  canonicalDownloadFileName,
  extensionForMimeType,
  normalizeAttachmentMimeType,
  sanitizeAttachmentFileName,
} from '@/domain/attachments';
import { t } from '@/i18n/core';
import { isOnline } from '@/services/connectivity';
import { getAttachmentsStorageDir } from '@/services/logbookAttachmentPrepare';
import { runSyncSafe, syncManager } from '@/services/syncService';

let drainInFlight: Promise<void> | null = null;
let redrainRequested = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = 1_500;
const INITIAL_RETRY_DELAY_MS = 1_500;
const MAX_RETRY_DELAY_MS = 15_000;

const cacheInFlightById = new Map<string, Promise<string | null>>();
const cacheFailedIds = new Set<string>();
const missingLocalFileIds = new Set<string>();

function isServerReachable(): boolean {
  return isOnline() || syncManager.getSnapshot().connection === 'online';
}

function isHttpUrl(url: string | null | undefined): boolean {
  if (!url) {
    return false;
  }
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

export function localAttachmentFileExists(uri: string | null | undefined): boolean {
  if (!uri) {
    return false;
  }
  try {
    if (uri.startsWith('file://')) {
      const file = new File(uri);
      return file.exists && (typeof file.size !== 'number' || file.size > 0);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Checks the deterministic durable path `Paths.document/logbook-attachments/attachment-<id>.<ext>`
 * so local files can be recovered even if `local_file_path` was cleared (e.g. after a DB reset).
 */
export function findLocalAttachmentOnDisk(
  attachmentId: string,
  mimeType?: string | null,
  fileName?: string | null,
): string | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    const dir = getAttachmentsStorageDir();
    const normalizedMime = normalizeAttachmentMimeType(mimeType, fileName);
    const preferredExt = normalizedMime ? extensionForMimeType(normalizedMime) : null;
    const candidates = preferredExt
      ? [preferredExt, ...['jpg', 'png', 'pdf'].filter((ext) => ext !== preferredExt)]
      : ['jpg', 'png', 'pdf'];
    for (const ext of candidates) {
      const candidate = new File(dir, `attachment-${attachmentId}.${ext}`);
      if (candidate.exists && (typeof candidate.size !== 'number' || candidate.size > 0)) {
        return candidate.uri;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function resolveUsableLocalAttachmentUri(attachment: {
  id: string;
  localFilePath: string | null;
  fileUrl?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
}): string | null {
  if (attachment.localFilePath && localAttachmentFileExists(attachment.localFilePath)) {
    return attachment.localFilePath;
  }
  if (attachment.fileUrl && localAttachmentFileExists(attachment.fileUrl)) {
    return attachment.fileUrl;
  }
  return findLocalAttachmentOnDisk(attachment.id, attachment.mimeType, attachment.fileName);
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
    void drainLogbookAttachmentUploads();
  }, delay);
}

function markCacheFailed(attachmentId: string, reason: string): void {
  if (cacheFailedIds.has(attachmentId)) {
    return;
  }
  cacheFailedIds.add(attachmentId);
  console.warn(`[logbookAttachmentWorker] Skipping cache for ${attachmentId}: ${reason}`);
}

/**
 * Drains local PENDING/UPLOADING/ERROR logbook attachments: pushes metadata via sync,
 * then uploads the binary file via multipart to Cloudinary.
 * Concurrent calls coalesce into a single in-flight drain.
 */
export function drainLogbookAttachmentUploads(): Promise<void> {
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
      console.warn('[logbookAttachmentWorker] Drain failed', error);
    } finally {
      drainInFlight = null;
      if (redrainRequested) {
        void drainLogbookAttachmentUploads();
      }
    }
  })();

  return drainInFlight;
}

async function drainOnce(): Promise<void> {
  if (!isServerReachable()) {
    return;
  }

  const pending = await database
    .get<LogbookAttachment>('logbook_attachments')
    .query(
      Q.where('url_type', 'LOCAL'),
      Q.where('upload_status', Q.oneOf(['PENDING', 'UPLOADING', 'ERROR'])),
    )
    .fetch();

  for (const record of pending) {
    if (!isServerReachable()) {
      return;
    }
    if (missingLocalFileIds.has(record.id)) {
      continue;
    }
    await uploadOne(record);
  }
}

/**
 * Manually retries failed/pending uploads for the given attachment IDs.
 * Reports `hasMissingFiles: true` when any targeted attachment no longer has its file on disk.
 */
export async function retryLogbookAttachmentUploads(attachmentIds: readonly string[]): Promise<{
  hasMissingFiles: boolean;
}> {
  for (const id of attachmentIds) {
    missingLocalFileIds.delete(id);
    cacheFailedIds.delete(id);
  }
  await drainLogbookAttachmentUploads();

  if (attachmentIds.length === 0) {
    return { hasMissingFiles: false };
  }
  const hasMissingFiles = attachmentIds.some((id) => missingLocalFileIds.has(id));
  return { hasMissingFiles };
}

async function ensureSynced(attachmentId: string): Promise<void> {
  const ok = await runSyncSafe();
  if (ok) {
    return;
  }
  const snapshotError = syncManager.getSnapshot().error;
  throw new Error(
    snapshotError
      ? `sync failed for attachment ${attachmentId}: ${snapshotError}`
      : `sync failed for attachment ${attachmentId}`,
  );
}

async function setLocalUploadStatus(
  record: LogbookAttachment,
  status: LogbookAttachmentUploadStatus,
  localFilePath?: string,
): Promise<void> {
  await writeLocal(async () => {
    await record.update((r) => {
      const wasSynced = r._raw._status === 'synced';
      const prevChanged = r._raw._changed;
      r.uploadStatus = status;
      if (localFilePath && r.localFilePath !== localFilePath) {
        r.localFilePath = localFilePath;
      }
      if (wasSynced) {
        r._raw._status = 'synced';
        r._raw._changed = prevChanged;
      }
    });
  });
}

async function uploadOne(record: LogbookAttachment): Promise<void> {
  const localUri = resolveUsableLocalAttachmentUri(record);

  try {
    if (!localUri) {
      missingLocalFileIds.add(record.id);
      console.warn(
        '[logbookAttachmentWorker] Missing local file for',
        record.id,
        '(localFilePath:',
        record.localFilePath,
        ')',
      );
      if (record.uploadStatus !== 'ERROR') {
        await setLocalUploadStatus(record, 'ERROR');
      }
      return;
    }

    missingLocalFileIds.delete(record.id);

    if (record.uploadStatus === 'ERROR' || record.localFilePath !== localUri) {
      await setLocalUploadStatus(record, 'PENDING', localUri);
    }

    await ensureSynced(record.id);
    if (record.urlType === 'REMOTE' && record.uploadStatus === 'UPLOADED') {
      return;
    }
    await setLocalUploadStatus(record, 'UPLOADING', localUri);

    const response = await uploadLogbookAttachment(
      record.id,
      localUri,
      record.fileName,
      record.mimeType,
    );
    await applyServerLogbookAttachmentUpdate(response, { localFilePath: localUri });
    retryDelayMs = INITIAL_RETRY_DELAY_MS;
  } catch (error) {
    const detail = isApiError(error)
      ? `${error.message} (HTTP ${error.status ?? '?'})`
      : error instanceof Error
        ? error.message
        : String(error);
    console.warn('[logbookAttachmentWorker] Upload failed for', record.id, detail);
    const syncRelated = detail.toLowerCase().includes('sync') || !isServerReachable();
    try {
      await setLocalUploadStatus(record, syncRelated ? 'PENDING' : 'ERROR');
      if (syncRelated && isServerReachable()) {
        scheduleRetryDrain();
      }
    } catch (statusError) {
      console.warn('[logbookAttachmentWorker] Failed to update status for', record.id, statusError);
    }
  }
}

/**
 * Applies a server upload response without dirtying a synced record for push.
 */
export async function applyServerLogbookAttachmentUpdate(
  payload: LogbookAttachmentApiResponse,
  options?: { localFilePath?: string },
): Promise<boolean> {
  const matches = await database
    .get<LogbookAttachment>('logbook_attachments')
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
      r.fileUrl = payload.fileUrl;
      r.urlType = payload.urlType ?? 'REMOTE';
      r.uploadStatus = payload.uploadStatus ?? 'UPLOADED';
      r.fileSize = payload.fileSize;
      r.mimeType = payload.mimeType;
      if (options?.localFilePath) {
        r.localFilePath = options.localFilePath;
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
 * Resolves a logbook attachment to a local cached file URI (`local_file_path`) so viewing,
 * opening and sharing work offline once downloaded.
 */
export function resolveAndCacheLogbookAttachment(
  attachmentId: string,
  options?: { forceRetry?: boolean },
): Promise<string | null> {
  if (options?.forceRetry) {
    cacheFailedIds.delete(attachmentId);
  }
  if (cacheFailedIds.has(attachmentId)) {
    return Promise.resolve(null);
  }

  const existing = cacheInFlightById.get(attachmentId);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const matches = await database
        .get<LogbookAttachment>('logbook_attachments')
        .query(Q.where('id', attachmentId))
        .fetch();
      const record = matches[0] ?? null;
      if (!record) {
        return null;
      }

      const existingLocalUri = resolveUsableLocalAttachmentUri(record);
      if (existingLocalUri) {
        return existingLocalUri;
      }

      if (record.urlType === 'LOCAL' && !isHttpUrl(record.fileUrl)) {
        return null;
      }

      if (!isServerReachable()) {
        return null;
      }

      let signedUrl: string;
      try {
        signedUrl = await fetchLogbookAttachmentDownloadUrl(attachmentId);
      } catch (fetchErr) {
        if (isHttpUrl(record.fileUrl)) {
          signedUrl = record.fileUrl;
        } else {
          markCacheFailed(
            attachmentId,
            fetchErr instanceof Error ? fetchErr.message : 'download URL unavailable',
          );
          return null;
        }
      }

      if (!isHttpUrl(signedUrl)) {
        markCacheFailed(attachmentId, 'non-HTTP download URL');
        return null;
      }

      if (Platform.OS === 'web') {
        return signedUrl;
      }

      const dir = getAttachmentsStorageDir();
      const normalizedMime =
        normalizeAttachmentMimeType(record.mimeType, record.fileName) ?? 'application/pdf';
      const ext = extensionForMimeType(normalizedMime);
      const targetFile = new File(dir, `attachment-${attachmentId}.${ext}`);

      try {
        const downloaded = await File.downloadFileAsync(signedUrl, targetFile, {
          idempotent: true,
        });
        if (downloaded.uri) {
          await writeLocal(async () => {
            await record.update((r) => {
              const wasSynced = r._raw._status === 'synced';
              const prevChanged = r._raw._changed;
              r.localFilePath = downloaded.uri;
              if (wasSynced) {
                r._raw._status = 'synced';
                r._raw._changed = prevChanged;
              }
            });
          });
          return downloaded.uri;
        }
        return signedUrl;
      } catch (downloadErr) {
        markCacheFailed(
          attachmentId,
          downloadErr instanceof Error ? downloadErr.message : 'download failed',
        );
        try {
          if (targetFile.exists) {
            targetFile.delete();
          }
        } catch {
          // Ignore cleanup errors
        }
        return null;
      }
    } catch (err) {
      markCacheFailed(attachmentId, err instanceof Error ? err.message : 'resolve failed');
      return null;
    } finally {
      cacheInFlightById.delete(attachmentId);
    }
  })();

  cacheInFlightById.set(attachmentId, task);
  return task;
}

/**
 * Fast preview resolver for thumbnails/images: prefers local disk cache, then signed HTTP URL
 * while caching in the background.
 */
export async function resolveAttachmentPreviewUri(attachment: {
  id: string;
  localFilePath: string | null;
  fileUrl: string;
  urlType: 'LOCAL' | 'REMOTE';
  mimeType?: string | null;
  fileName?: string | null;
}): Promise<string | null> {
  const localUri = resolveUsableLocalAttachmentUri(attachment);
  if (localUri) {
    return localUri;
  }
  if (isHttpUrl(attachment.fileUrl) && isServerReachable()) {
    void resolveAndCacheLogbookAttachment(attachment.id);
    return attachment.fileUrl;
  }
  if (attachment.urlType === 'REMOTE') {
    return resolveAndCacheLogbookAttachment(attachment.id);
  }
  return null;
}

export type AttachmentActionTarget = {
  id: string;
  fileName: string;
  mimeType: string;
  localFilePath: string | null;
};

export type SaveAttachmentResult =
  | { status: 'saved'; fileName: string }
  | { status: 'shared'; fileName: string }
  | { status: 'canceled'; fileName: string };

function isPickerCancelledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = 'code' in error && typeof error.code === 'string' ? error.code.toLowerCase() : '';
  const message =
    'message' in error && typeof error.message === 'string' ? error.message.toLowerCase() : '';
  return (
    code.includes('cancel') ||
    message.includes('cancelled by the user') ||
    message.includes('canceled by the user') ||
    message.includes('picker was cancelled') ||
    message.includes('picker was canceled')
  );
}

async function resolveAttachmentUriOrThrow(attachment: AttachmentActionTarget): Promise<string> {
  const localUri =
    resolveUsableLocalAttachmentUri(attachment) ??
    (await resolveAndCacheLogbookAttachment(attachment.id, { forceRetry: true }));

  if (!localUri) {
    throw new Error(
      isServerReachable()
        ? t('logbook:attachments.viewer.downloadFailed')
        : t('logbook:attachments.viewer.offlineUnavailable'),
    );
  }
  return localUri;
}

/**
 * Downloads (if needed) and saves a logbook attachment to device storage:
 * - Android: opens the system folder picker (SAF) and writes the binary file directly to the chosen folder.
 * - iOS: opens the native system sheet (which includes "Save Image" / "Save to Files").
 * - Web: triggers a browser file download.
 */
export async function saveLogbookAttachmentToDevice(
  attachment: AttachmentActionTarget,
): Promise<SaveAttachmentResult> {
  const localUri = await resolveAttachmentUriOrThrow(attachment);
  const normalizedMime =
    normalizeAttachmentMimeType(attachment.mimeType, attachment.fileName) ?? 'application/pdf';
  const downloadName = canonicalDownloadFileName(attachment.fileName, normalizedMime);

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      try {
        const res = await fetch(localUri);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = downloadName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000);
        return { status: 'saved', fileName: downloadName };
      } catch {
        window.open(localUri, '_blank', 'noopener,noreferrer');
        return { status: 'saved', fileName: downloadName };
      }
    }
    throw new Error(t('logbook:attachments.viewer.downloadFailed'));
  }

  if (Platform.OS === 'android') {
    if (!localUri.startsWith('file://')) {
      throw new Error(t('logbook:attachments.viewer.downloadFailed'));
    }

    let pickedDir: Directory;
    try {
      pickedDir = await Directory.pickDirectoryAsync();
    } catch (error) {
      if (isPickerCancelledError(error)) {
        return { status: 'canceled', fileName: downloadName };
      }
      console.warn('[logbookAttachmentWorker] Folder picker failed', error);
      throw new Error(t('logbook:attachments.viewer.downloadFailed'));
    }

    let destination: File | null = null;
    try {
      const bytes = await new File(localUri).bytes();
      destination = pickedDir.createFile(downloadName, normalizedMime);
      destination.write(bytes);
      return { status: 'saved', fileName: downloadName };
    } catch (error) {
      console.warn('[logbookAttachmentWorker] Failed saving attachment to SAF folder', error);
      if (destination) {
        try {
          destination.delete();
        } catch {
          // Ignore cleanup errors for partial destination file
        }
      }
      throw new Error(t('logbook:attachments.viewer.downloadFailed'));
    }
  }

  await shareOrOpenLogbookAttachment(attachment);
  return { status: 'shared', fileName: downloadName };
}

/**
 * Downloads (if needed) and opens the native share / open sheet with the original filename.
 */
export async function shareOrOpenLogbookAttachment(
  attachment: AttachmentActionTarget,
): Promise<void> {
  if (!(await isAvailableAsync())) {
    throw new Error(t('logbook:attachments.viewer.shareUnavailable'));
  }

  let localUri = await resolveAttachmentUriOrThrow(attachment);

  const normalizedMime =
    normalizeAttachmentMimeType(attachment.mimeType, attachment.fileName) ?? 'application/pdf';
  const safeName = sanitizeAttachmentFileName(attachment.fileName, normalizedMime);

  if (Platform.OS !== 'web' && localUri.startsWith('file://')) {
    try {
      const shareFile = new File(Paths.cache, safeName);
      if (shareFile.exists) {
        shareFile.delete();
      }
      await new File(localUri).copy(shareFile);
      localUri = shareFile.uri;
    } catch {
      // Fallback to direct cached URI if renaming copy fails
    }
  }

  const uti =
    normalizedMime === 'application/pdf'
      ? 'com.adobe.pdf'
      : normalizedMime === 'image/png'
        ? 'public.png'
        : 'public.jpeg';

  await shareAsync(localUri, {
    mimeType: normalizedMime,
    UTI: uti,
    dialogTitle: safeName,
  });
}
