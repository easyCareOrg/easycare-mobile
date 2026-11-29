/**
 * Shared types, labels, and pure presentation helpers for handover audios & extraction drafts
 * (no WatermelonDB or React Native runtime deps).
 */

import type { BadgeTone } from '@/components/ds/variants';
import type { AudioProcessingStatus } from '@/database/models/HandoverAudio';

export type HandoverExtractionType = 'TASK' | 'INCIDENT' | 'MEDICATION_LOG' | 'VITAL_SIGN' | 'NOTE';

export type HandoverExtractionStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'DISMISSED' | 'DUPLICATE';

export const EXTRACTION_DISPLAY_ORDER: readonly HandoverExtractionType[] = [
  'TASK',
  'INCIDENT',
  'MEDICATION_LOG',
  'VITAL_SIGN',
  'NOTE',
];

export const EXTRACTION_TYPE_LABELS: Record<HandoverExtractionType, string> = {
  TASK: 'Tarea',
  INCIDENT: 'Incidencia',
  MEDICATION_LOG: 'Toma de medicación',
  VITAL_SIGN: 'Signo vital',
  NOTE: 'Nota',
};

export const EXTRACTION_STATUS_LABELS: Record<HandoverExtractionStatus, string> = {
  PENDING_REVIEW: 'Pendiente',
  CONFIRMED: 'Confirmado',
  DISMISSED: 'Descartado',
  DUPLICATE: 'Ya registrado',
};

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

const PROCESSING_STATUS_META: Record<AudioProcessingStatus, HandoverProcessingStatusMeta> = {
  PENDING: {
    label: 'Pendiente de subir',
    tone: 'warning',
    isInProgress: false,
    transcriptionFallback:
      'Audio guardado en el dispositivo. La transcripción estará disponible tras subirlo.',
    extractionsEmptyMessage: 'Los borradores aparecerán cuando termine el procesamiento.',
  },
  UPLOADING: {
    label: 'Subiendo…',
    tone: 'brand',
    isInProgress: true,
    transcriptionFallback: 'Subiendo el audio al servidor…',
    extractionsEmptyMessage: 'Los borradores aparecerán cuando termine el procesamiento.',
  },
  UPLOADED: {
    label: 'En cola…',
    tone: 'brand',
    isInProgress: true,
    transcriptionFallback: 'Audio recibido. En cola para transcribir…',
    extractionsEmptyMessage: 'Los borradores aparecerán cuando termine el procesamiento.',
  },
  PROCESSING: {
    label: 'Transcribiendo…',
    tone: 'brand',
    isInProgress: true,
    transcriptionFallback: 'Transcribiendo el audio en el servidor…',
    extractionsEmptyMessage: 'Los borradores aparecerán cuando termine el procesamiento.',
  },
  EXTRACTING: {
    label: 'Extrayendo…',
    tone: 'brand',
    isInProgress: true,
    transcriptionFallback: 'Generando resumen y borradores a partir de la transcripción…',
    extractionsEmptyMessage: 'Los borradores aparecerán cuando termine el procesamiento.',
  },
  COMPLETED: {
    label: 'Completado',
    tone: 'success',
    isInProgress: false,
    transcriptionFallback: 'Aún no hay transcripción disponible para este audio.',
    extractionsEmptyMessage: 'No se extrajeron elementos de este audio.',
  },
  ERROR: {
    label: 'Error al procesar',
    tone: 'danger',
    isInProgress: false,
    transcriptionFallback: 'No se pudo procesar el audio.',
    extractionsEmptyMessage: 'No se pudieron extraer borradores porque el procesamiento falló.',
  },
};

export function getHandoverProcessingStatusMeta(
  status: AudioProcessingStatus | string | null | undefined,
): HandoverProcessingStatusMeta {
  if (status && status in PROCESSING_STATUS_META) {
    return PROCESSING_STATUS_META[status as AudioProcessingStatus];
  }
  return PROCESSING_STATUS_META.PENDING;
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
        label: EXTRACTION_STATUS_LABELS.CONFIRMED,
        tone: 'success',
        isActionable: false,
      };
    case 'DISMISSED':
      return {
        label: EXTRACTION_STATUS_LABELS.DISMISSED,
        tone: 'neutral',
        isActionable: false,
      };
    case 'DUPLICATE':
      return {
        label: EXTRACTION_STATUS_LABELS.DUPLICATE,
        tone: 'brand',
        isActionable: true,
      };
    case 'PENDING_REVIEW':
    default:
      return {
        label: EXTRACTION_STATUS_LABELS.PENDING_REVIEW,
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

const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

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
    return `Hoy · ${timeStr}`;
  }

  const yesterday = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate() - 1,
  );
  if (isSameCalendarDay(date, yesterday)) {
    return `Ayer · ${timeStr}`;
  }

  const month = MONTHS_SHORT_ES[date.getMonth()] ?? '';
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
