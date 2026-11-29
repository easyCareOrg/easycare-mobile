import { getDateBcp47Tag } from '@/i18n/dateLocale';

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_ENTRY = 5;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export type AllowedAttachmentMimeType = (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];

export type AttachmentEntryType = 'INCIDENT' | 'VITAL_SIGN';

export type DraftAttachment = {
  id: string;
  localUri: string;
  fileName: string;
  mimeType: AllowedAttachmentMimeType;
  fileSize: number;
};

export type AttachmentValidationErrorCode =
  'MAX_COUNT' | 'INVALID_FORMAT' | 'EMPTY_FILE' | 'TOO_LARGE';

export type AttachmentValidationResult =
  | {
      ok: true;
      mimeType: AllowedAttachmentMimeType;
      fileName: string;
      fileSize: number;
    }
  | {
      ok: false;
      code: AttachmentValidationErrorCode;
    };

export function normalizeAttachmentMimeType(
  mimeType?: string | null,
  fileName?: string | null,
): AllowedAttachmentMimeType | null {
  const normalizedMime = mimeType?.trim().toLowerCase() ?? '';
  if (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') {
    return 'image/jpeg';
  }
  if (normalizedMime === 'image/png') {
    return 'image/png';
  }
  if (normalizedMime === 'application/pdf') {
    return 'application/pdf';
  }

  // If a non-empty MIME type was explicitly provided and isn't a generic octet-stream,
  // reject disallowed MIME types even if the filename claims a different extension.
  if (normalizedMime && normalizedMime !== 'application/octet-stream') {
    return null;
  }

  const lowerName = fileName?.trim().toLowerCase() ?? '';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (lowerName.endsWith('.png')) {
    return 'image/png';
  }
  if (lowerName.endsWith('.pdf')) {
    return 'application/pdf';
  }

  return null;
}

export function isImageMimeType(mimeType?: string | null): boolean {
  const normalized = normalizeAttachmentMimeType(mimeType);
  return normalized === 'image/jpeg' || normalized === 'image/png';
}

export function isPdfMimeType(mimeType?: string | null): boolean {
  return normalizeAttachmentMimeType(mimeType) === 'application/pdf';
}

export function extensionForMimeType(mimeType: AllowedAttachmentMimeType): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'application/pdf':
      return 'pdf';
    case 'image/jpeg':
    default:
      return 'jpg';
  }
}

export function sanitizeAttachmentFileName(
  fileName: string | null | undefined,
  mimeType: AllowedAttachmentMimeType,
): string {
  const ext = extensionForMimeType(mimeType);
  const rawBase = (fileName ?? '')
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

  const fallbackName =
    mimeType === 'application/pdf'
      ? 'documento.pdf'
      : mimeType === 'image/png'
        ? 'imagen.png'
        : 'foto.jpg';

  if (!rawBase) {
    return fallbackName;
  }

  const hasMatchingExt =
    mimeType === 'image/jpeg'
      ? /\.(jpe?g)$/i.test(rawBase)
      : mimeType === 'image/png'
        ? /\.png$/i.test(rawBase)
        : /\.pdf$/i.test(rawBase);

  const withoutWrongExt = hasMatchingExt ? rawBase : rawBase.replace(/\.[^.]+$/, '');
  const candidate = hasMatchingExt
    ? rawBase
    : `${withoutWrongExt || fallbackName.replace(/\.[^.]+$/, '')}.${ext}`;

  if (candidate.length <= 200) {
    return candidate;
  }

  const suffix = `.${ext}`;
  const stem = candidate.slice(0, 200 - suffix.length);
  return `${stem}${suffix}`;
}

/**
 * Returns a sanitized filename with a canonical lowercase extension (`.jpg`, `.png`, `.pdf`)
 * so Android SAF providers never duplicate extensions on uppercase or `.jpeg` filenames.
 */
export function canonicalDownloadFileName(
  fileName: string | null | undefined,
  mimeType: AllowedAttachmentMimeType,
): string {
  const safe = sanitizeAttachmentFileName(fileName, mimeType);
  const ext = extensionForMimeType(mimeType);
  return safe.replace(/\.[^.]+$/, `.${ext}`);
}

export function validateDraftAttachment(
  candidate: {
    fileName?: string | null;
    mimeType?: string | null;
    fileSize?: number | null;
  },
  currentCount: number,
): AttachmentValidationResult {
  if (currentCount >= MAX_ATTACHMENTS_PER_ENTRY) {
    return { ok: false, code: 'MAX_COUNT' };
  }

  const mimeType = normalizeAttachmentMimeType(candidate.mimeType, candidate.fileName);
  if (!mimeType) {
    return { ok: false, code: 'INVALID_FORMAT' };
  }

  const size = candidate.fileSize;
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
    return { ok: false, code: 'EMPTY_FILE' };
  }

  if (size > MAX_ATTACHMENT_SIZE_BYTES) {
    return { ok: false, code: 'TOO_LARGE' };
  }

  return {
    ok: true,
    mimeType,
    fileName: sanitizeAttachmentFileName(candidate.fileName, mimeType),
    fileSize: Math.round(size),
  };
}

export function formatFileSize(bytes: number | null | undefined, bcp47Tag?: string): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const mb = bytes / (1024 * 1024);
  const locale = bcp47Tag ?? getDateBcp47Tag();
  try {
    const formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(mb);
    return `${formatted} MB`;
  } catch {
    return `${mb.toFixed(1)} MB`;
  }
}

export function buildAttachmentEntryKey(entryType: AttachmentEntryType, entryId: string): string {
  return `${entryType}:${entryId}`;
}
