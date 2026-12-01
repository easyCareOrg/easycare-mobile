import { Image, Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  MAX_ATTACHMENTS_PER_ENTRY,
  extensionForMimeType,
  normalizeAttachmentMimeType,
  sanitizeAttachmentFileName,
  validateDraftAttachment,
  type AllowedAttachmentMimeType,
  type AttachmentValidationErrorCode,
  type DraftAttachment,
} from '@/domain/attachments';
import { t } from '@/i18n/core';

const MAX_LONG_EDGE_PX = 1600;
const JPEG_COMPRESS_QUALITY = 0.78;
const ATTACHMENTS_DIR_NAME = 'logbook-attachments';

export class AttachmentValidationError extends Error {
  readonly code: AttachmentValidationErrorCode;

  constructor(code: AttachmentValidationErrorCode) {
    super(messageForValidationError(code));
    this.name = 'AttachmentValidationError';
    this.code = code;
  }
}

export function messageForValidationError(code: AttachmentValidationErrorCode): string {
  switch (code) {
    case 'MAX_COUNT':
      return t('logbook:attachments.errors.maxCount', { max: MAX_ATTACHMENTS_PER_ENTRY });
    case 'INVALID_FORMAT':
      return t('logbook:attachments.errors.invalidFormat');
    case 'TOO_LARGE':
      return t('logbook:attachments.errors.tooLarge');
    case 'EMPTY_FILE':
    default:
      return t('logbook:attachments.errors.emptyFile');
  }
}

export function getAttachmentsStorageDir(): Directory {
  const dir = new Directory(Paths.document, ATTACHMENTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function readLocalFileSize(uri: string): number | null {
  try {
    if (!uri.startsWith('file://')) {
      return null;
    }
    const file = new File(uri);
    if (!file.exists) {
      return null;
    }
    return typeof file.size === 'number' ? file.size : null;
  } catch {
    return null;
  }
}

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) =>
        reject(
          error instanceof Error ? error : new Error(t('logbook:attachments.errors.readFailed')),
        ),
    );
  });
}

function isHeicImage(mimeType?: string | null, fileName?: string | null): boolean {
  const mime = mimeType?.trim().toLowerCase() ?? '';
  const name = fileName?.trim().toLowerCase() ?? '';
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

/**
 * Optimizes and validates a photo captured with the camera or picked from the gallery.
 * Preserves PNG when the source is PNG and fits within 5 MB; converts camera/JPEG/HEIC to JPEG.
 */
export async function preparePickedImageAttachment(
  candidate: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
    fileSize?: number | null;
    source: 'camera' | 'gallery';
  },
  currentCount: number,
): Promise<DraftAttachment> {
  if (currentCount >= MAX_ATTACHMENTS_PER_ENTRY) {
    throw new AttachmentValidationError('MAX_COUNT');
  }

  let targetMime: AllowedAttachmentMimeType;
  if (candidate.source === 'camera') {
    targetMime = 'image/jpeg';
  } else if (isHeicImage(candidate.mimeType, candidate.fileName)) {
    targetMime = 'image/jpeg';
  } else {
    const normalized = normalizeAttachmentMimeType(candidate.mimeType, candidate.fileName);
    if (normalized !== 'image/jpeg' && normalized !== 'image/png') {
      throw new AttachmentValidationError('INVALID_FORMAT');
    }
    targetMime = normalized;
  }

  let preparedUri = candidate.uri;
  let preparedSize = candidate.fileSize ?? readLocalFileSize(candidate.uri);

  if (Platform.OS !== 'web') {
    const { width, height } = await getImageSize(candidate.uri);
    const longEdge = Math.max(width, height);
    const actions: ImageManipulator.Action[] = [];
    if (longEdge > MAX_LONG_EDGE_PX) {
      const scale = MAX_LONG_EDGE_PX / longEdge;
      actions.push({
        resize: {
          width: Math.round(width * scale),
          height: Math.round(height * scale),
        },
      });
    }

    const manipulated = await ImageManipulator.manipulateAsync(candidate.uri, actions, {
      compress: targetMime === 'image/png' ? 1 : JPEG_COMPRESS_QUALITY,
      format:
        targetMime === 'image/png'
          ? ImageManipulator.SaveFormat.PNG
          : ImageManipulator.SaveFormat.JPEG,
    });
    preparedUri = manipulated.uri;
    preparedSize = readLocalFileSize(preparedUri) ?? preparedSize;
  }

  const defaultName =
    candidate.source === 'camera'
      ? `foto_${new Date().toISOString().slice(0, 10)}.jpg`
      : candidate.fileName;

  const validated = validateDraftAttachment(
    {
      fileName: defaultName,
      mimeType: targetMime,
      fileSize: preparedSize,
    },
    currentCount,
  );

  if (!validated.ok) {
    cleanupTempAttachmentUri(preparedUri);
    throw new AttachmentValidationError(validated.code);
  }

  return {
    id: Crypto.randomUUID(),
    localUri: preparedUri,
    fileName: validated.fileName,
    mimeType: validated.mimeType,
    fileSize: validated.fileSize,
  };
}

/**
 * Validates a file chosen via `expo-document-picker` (PDF, JPG or PNG, <= 5 MB).
 */
export async function preparePickedDocumentAttachment(
  candidate: {
    uri: string;
    name?: string | null;
    mimeType?: string | null;
    size?: number | null;
  },
  currentCount: number,
): Promise<DraftAttachment> {
  const actualSize = readLocalFileSize(candidate.uri) ?? candidate.size ?? null;
  const validated = validateDraftAttachment(
    {
      fileName: candidate.name,
      mimeType: candidate.mimeType,
      fileSize: actualSize,
    },
    currentCount,
  );

  if (!validated.ok) {
    cleanupTempAttachmentUri(candidate.uri);
    throw new AttachmentValidationError(validated.code);
  }

  return {
    id: Crypto.randomUUID(),
    localUri: candidate.uri,
    fileName: validated.fileName,
    mimeType: validated.mimeType,
    fileSize: validated.fileSize,
  };
}

/**
 * Copies a draft attachment into durable app storage (`Paths.document/logbook-attachments/`)
 * so it remains available offline across restarts and OS cache eviction.
 */
export async function persistDraftAttachmentToDocuments(
  draft: DraftAttachment,
): Promise<DraftAttachment> {
  if (Platform.OS === 'web') {
    return draft;
  }

  const dir = getAttachmentsStorageDir();
  const ext = extensionForMimeType(draft.mimeType);
  const targetFile = new File(dir, `attachment-${draft.id}.${ext}`);

  if (targetFile.exists) {
    targetFile.delete();
  }

  const sourceFile = new File(draft.localUri);
  if (!sourceFile.exists) {
    return draft;
  }
  await sourceFile.copy(targetFile);

  const persistedSize =
    targetFile.exists && typeof targetFile.size === 'number' && targetFile.size > 0
      ? targetFile.size
      : null;
  if (persistedSize === null) {
    throw new Error(t('logbook:attachments.errors.readFailed'));
  }

  return {
    ...draft,
    localUri: targetFile.uri,
    fileName: sanitizeAttachmentFileName(draft.fileName, draft.mimeType),
    fileSize: persistedSize,
  };
}

/** Best-effort removal of a temporary cached file (never touches non-cache user paths). */
export function cleanupTempAttachmentUri(uri: string | null | undefined): void {
  if (!uri || Platform.OS === 'web' || !uri.startsWith('file://')) {
    return;
  }
  try {
    const cachePrefix = Paths.cache.uri;
    if (cachePrefix && uri.startsWith(cachePrefix)) {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

/** Best-effort removal of a file inside `Paths.document/logbook-attachments/`. */
export function deletePersistedAttachmentFile(uri: string | null | undefined): void {
  if (!uri || Platform.OS === 'web' || !uri.startsWith('file://')) {
    return;
  }
  try {
    const dirUri = new Directory(Paths.document, ATTACHMENTS_DIR_NAME).uri;
    if (dirUri && uri.startsWith(dirUri)) {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}
