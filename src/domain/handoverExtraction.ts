/**
 * Shared types, labels, and pure presentation helpers for handover audios & extraction drafts
 * (no WatermelonDB or React Native runtime deps).
 */

import type { BadgeTone } from '@/components/ds/variants';
import type { AudioProcessingStatus } from '@/database/models/HandoverAudio';
import { t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';

export type HandoverExtractionType = 'TASK' | 'INCIDENT' | 'MEDICATION_LOG' | 'VITAL_SIGN' | 'NOTE';

export type HandoverExtractionStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'DISMISSED' | 'DUPLICATE';

export const EXTRACTION_DISPLAY_ORDER: readonly HandoverExtractionType[] = [
  'TASK',
  'INCIDENT',
  'MEDICATION_LOG',
  'VITAL_SIGN',
  'NOTE',
];

const EXTRACTION_TYPE_LABEL_KEYS = {
  TASK: 'logbook:extraction.types.task',
  INCIDENT: 'logbook:extraction.types.incident',
  MEDICATION_LOG: 'logbook:extraction.types.medicationLog',
  VITAL_SIGN: 'logbook:extraction.types.vitalSign',
  NOTE: 'logbook:extraction.types.note',
} as const satisfies Record<HandoverExtractionType, string>;

const EXTRACTION_STATUS_LABEL_KEYS = {
  PENDING_REVIEW: 'logbook:extraction.statuses.pendingReview',
  CONFIRMED: 'logbook:extraction.statuses.confirmed',
  DISMISSED: 'logbook:extraction.statuses.dismissed',
  DUPLICATE: 'logbook:extraction.statuses.duplicate',
} as const satisfies Record<HandoverExtractionStatus, string>;

/** Localized label for an extraction type, or `null` for unknown API values. */
export function getExtractionTypeLabel(type: string): string | null {
  const key = EXTRACTION_TYPE_LABEL_KEYS[type as HandoverExtractionType];
  return key ? t(key) : null;
}

/** MVP types that can be confirmed into real entities. */
export const CONFIRMABLE_EXTRACTION_TYPES: ReadonlySet<HandoverExtractionType> = new Set([
  'TASK',
  'INCIDENT',
  'MEDICATION_LOG',
  'VITAL_SIGN',
]);

export type HandoverProcessingBadgeTone = BadgeTone | 'success';

export type HandoverProcessingStatusMeta = {
  label: string;
  tone: HandoverProcessingBadgeTone;
  isInProgress: boolean;
  transcriptionFallback: string;
  extractionsEmptyMessage: string;
};

type ProcessingStatusConfig = {
  i18nKey:
    'pending' | 'uploading' | 'uploaded' | 'processing' | 'extracting' | 'completed' | 'error';
  tone: HandoverProcessingBadgeTone;
  isInProgress: boolean;
  extractionsEmptyKey: 'extractionsInProgress' | 'extractionsEmpty' | 'extractionsFailed';
};

const PROCESSING_STATUS_CONFIG: Record<AudioProcessingStatus, ProcessingStatusConfig> = {
  PENDING: {
    i18nKey: 'pending',
    tone: 'warning',
    isInProgress: false,
    extractionsEmptyKey: 'extractionsInProgress',
  },
  UPLOADING: {
    i18nKey: 'uploading',
    tone: 'brand',
    isInProgress: true,
    extractionsEmptyKey: 'extractionsInProgress',
  },
  UPLOADED: {
    i18nKey: 'uploaded',
    tone: 'brand',
    isInProgress: true,
    extractionsEmptyKey: 'extractionsInProgress',
  },
  PROCESSING: {
    i18nKey: 'processing',
    tone: 'brand',
    isInProgress: true,
    extractionsEmptyKey: 'extractionsInProgress',
  },
  EXTRACTING: {
    i18nKey: 'extracting',
    tone: 'brand',
    isInProgress: true,
    extractionsEmptyKey: 'extractionsInProgress',
  },
  COMPLETED: {
    i18nKey: 'completed',
    tone: 'success',
    isInProgress: false,
    extractionsEmptyKey: 'extractionsEmpty',
  },
  ERROR: {
    i18nKey: 'error',
    tone: 'danger',
    isInProgress: false,
    extractionsEmptyKey: 'extractionsFailed',
  },
};

export function getHandoverProcessingStatusMeta(
  status: AudioProcessingStatus | string | null | undefined,
): HandoverProcessingStatusMeta {
  const config =
    status && status in PROCESSING_STATUS_CONFIG
      ? PROCESSING_STATUS_CONFIG[status as AudioProcessingStatus]
      : PROCESSING_STATUS_CONFIG.PENDING;
  return {
    label: t(`logbook:processingStatus.${config.i18nKey}.label`),
    tone: config.tone,
    isInProgress: config.isInProgress,
    transcriptionFallback: t(`logbook:processingStatus.${config.i18nKey}.transcriptionFallback`),
    extractionsEmptyMessage: t(`logbook:processingStatus.${config.extractionsEmptyKey}`),
  };
}

export type ExtractionStatusVisual = {
  label: string;
  tone: HandoverProcessingBadgeTone;
  isActionable: boolean;
};

export function getExtractionStatusVisual(
  status: HandoverExtractionStatus | string,
): ExtractionStatusVisual {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: t(EXTRACTION_STATUS_LABEL_KEYS.CONFIRMED),
        tone: 'success',
        isActionable: false,
      };
    case 'DISMISSED':
      return {
        label: t(EXTRACTION_STATUS_LABEL_KEYS.DISMISSED),
        tone: 'neutral',
        isActionable: false,
      };
    case 'DUPLICATE':
      return {
        label: t(EXTRACTION_STATUS_LABEL_KEYS.DUPLICATE),
        tone: 'brand',
        isActionable: true,
      };
    case 'PENDING_REVIEW':
    default:
      return {
        label: t(EXTRACTION_STATUS_LABEL_KEYS.PENDING_REVIEW),
        tone: 'warning',
        isActionable: true,
      };
  }
}

/**
 * Orders extractions by canonical display category while preserving relative order within each type.
 */
export function sortExtractionsForDisplay<T extends { type: string }>(items: readonly T[]): T[] {
  const rankByType = new Map<string, number>(
    EXTRACTION_DISPLAY_ORDER.map((type, index) => [type, index]),
  );
  return items
    .map((item, index) => ({
      item,
      index,
      rank: rankByType.get(item.type) ?? EXTRACTION_DISPLAY_ORDER.length,
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index))
    .map((entry) => entry.item);
}

function isSameCalendarDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function formatHourMinute(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Formats a handover recording timestamp as `Hoy · 14:20`, `Ayer · 09:05`, or `24 nov · 18:10`.
 */
export function formatHandoverRecordedAt(
  value: Date | number | string | null | undefined,
  referenceNow: Date = new Date(),
): string | null {
  if (value == null) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const timeStr = formatHourMinute(date);
  if (isSameCalendarDay(date, referenceNow)) {
    return `${t('logbook:dates.today')} · ${timeStr}`;
  }

  const yesterday = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate() - 1,
  );
  if (isSameCalendarDay(date, yesterday)) {
    return `${t('logbook:dates.yesterday')} · ${timeStr}`;
  }

  const month = new Intl.DateTimeFormat(getDateBcp47Tag(), { month: 'short' }).format(date);
  const dayStr =
    date.getFullYear() === referenceNow.getFullYear()
      ? `${date.getDate()} ${month}`
      : `${date.getDate()} ${month} ${date.getFullYear()}`;
  return `${dayStr} · ${timeStr}`;
}

/** Formats audio duration in seconds as `m:ss` (e.g. `0:42`, `2:05`), or `null` if unavailable. */
export function formatHandoverAudioDuration(seconds: number | undefined | null): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const totalSeconds = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

export type TaskPayload = {
  dailyTaskId: string;
  title?: string;
  notes?: string;
};

export type IncidentPayload = {
  type: string;
  severity: string;
  description: string;
  occurredAt?: string;
  requiresMedicalAttention?: boolean;
};

export type MedicationLogPayload = {
  prescriptionId: string;
  medicationName?: string;
  scheduledTime: number;
  outcome: 'ADMINISTERED' | 'OMITTED' | 'REFUSED';
  reason?: string;
};

export type VitalSignPayload = {
  vitalType: string;
  valuePrimary: number;
  valueSecondary?: number;
  unit: string;
  measuredAt?: string;
};

export function parsePayload<T extends Record<string, unknown>>(raw: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return {} as T;
  }
}
