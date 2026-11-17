import { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import {
  EXTRACTION_STATUS_LABELS,
  EXTRACTION_TYPE_LABELS,
  parsePayload,
  type HandoverExtractionStatus,
  type HandoverExtractionType,
  type IncidentPayload,
  type MedicationLogPayload,
  type TaskPayload,
  type VitalSignPayload,
} from '@/domain/handoverExtraction';
import { DOSE_STATUS_LABELS, type DoseOutcome } from '@/domain/emar';
import ExtractionEditModal from './ExtractionEditModal';
import { INCIDENT_SEVERITIES, INCIDENT_TYPES, VITAL_SIGN_TYPES } from './types';

type Props = {
  extraction: HandoverExtraction;
  canReview: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  onRecover: () => void;
  onSavePayload: (payload: Record<string, unknown>) => void;
};

function statusBadge(status: HandoverExtractionStatus) {
  switch (status) {
    case 'PENDING_REVIEW':
      return { bg: 'bg-amber-100', text: 'text-amber-800' };
    case 'CONFIRMED':
      return { bg: 'bg-emerald-100', text: 'text-emerald-800' };
    case 'DISMISSED':
      return { bg: 'bg-slate-200', text: 'text-slate-600' };
    case 'DUPLICATE':
      return { bg: 'bg-sky-100', text: 'text-sky-800' };
  }
}

function summarize(extraction: HandoverExtraction): string {
  const type = extraction.type as HandoverExtractionType;
  if (type === 'TASK') {
    const p = parsePayload<TaskPayload>(extraction.payloadJson);
    return `${p.title ?? 'Tarea'}${p.notes ? ` — ${p.notes}` : ''}`;
  }
  if (type === 'INCIDENT') {
    const p = parsePayload<IncidentPayload>(extraction.payloadJson);
    const typeLabel = INCIDENT_TYPES.find((t) => t.key === p.type)?.label ?? p.type ?? 'Incidencia';
    const severityLabel =
      INCIDENT_SEVERITIES.find((s) => s.key === p.severity)?.label ?? p.severity ?? '';
    return `${typeLabel}${severityLabel ? ` · ${severityLabel}` : ''}: ${p.description ?? ''}`;
  }
  if (type === 'MEDICATION_LOG') {
    const p = parsePayload<MedicationLogPayload>(extraction.payloadJson);
    const outcomeLabel =
      DOSE_STATUS_LABELS[(p.outcome as DoseOutcome) ?? 'ADMINISTERED'] ?? p.outcome;
    return `${p.medicationName ?? 'Medicación'} · ${outcomeLabel}${p.reason ? ` — ${p.reason}` : ''}`;
  }
  if (type === 'VITAL_SIGN') {
    const p = parsePayload<VitalSignPayload>(extraction.payloadJson);
    const label =
      VITAL_SIGN_TYPES.find((t) => t.key === p.vitalType)?.label ?? p.vitalType ?? 'Vital';
    const secondary = p.valueSecondary != null ? `/${p.valueSecondary}` : '';
    return `${label}: ${p.valuePrimary}${secondary} ${p.unit ?? ''}`.trim();
  }
  return extraction.sourceExcerpt ?? 'Borrador';
}

export default function ExtractionDraftCard({
  extraction,
  canReview,
  busy,
  onConfirm,
  onDismiss,
  onRecover,
  onSavePayload,
}: Props) {
  const [editing, setEditing] = useState(false);
  const badge = statusBadge(extraction.status);
  const typeLabel =
    EXTRACTION_TYPE_LABELS[extraction.type as HandoverExtractionType] ?? extraction.type;
  const summary = useMemo(() => summarize(extraction), [extraction]);

  const actionable =
    canReview && (extraction.status === 'PENDING_REVIEW' || extraction.status === 'DUPLICATE');

  return (
    <View className="mb-3 rounded-2xl border border-slate-200 bg-white p-3.5">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {typeLabel}
          </Text>
          <Text className="mt-1 text-sm font-medium text-slate-800">{summary}</Text>
          {extraction.sourceExcerpt ? (
            <Text className="mt-1 text-xs italic text-slate-500" numberOfLines={2}>
              “{extraction.sourceExcerpt}”
            </Text>
          ) : null}
        </View>
        <View className={`rounded-full px-2.5 py-0.5 ${badge.bg}`}>
          <Text className={`text-[11px] font-semibold ${badge.text}`}>
            {EXTRACTION_STATUS_LABELS[extraction.status]}
          </Text>
        </View>
      </View>

      {actionable ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {extraction.status === 'PENDING_REVIEW' ? (
            <>
              <Pressable
                disabled={busy}
                onPress={onConfirm}
                className="rounded-xl bg-teal-700 px-3 py-2 active:bg-teal-800"
              >
                <Text className="text-xs font-semibold text-white">Confirmar</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => setEditing(true)}
                className="rounded-xl bg-slate-100 px-3 py-2"
              >
                <Text className="text-xs font-semibold text-slate-700">Editar</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={onDismiss}
                className="rounded-xl bg-rose-50 px-3 py-2"
              >
                <Text className="text-xs font-semibold text-rose-700">Descartar</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              disabled={busy}
              onPress={onRecover}
              className="rounded-xl bg-sky-700 px-3 py-2 active:bg-sky-800"
            >
              <Text className="text-xs font-semibold text-white">Recuperar</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      <ExtractionEditModal
        visible={editing}
        type={extraction.type as HandoverExtractionType}
        payloadJson={extraction.payloadJson}
        onClose={() => setEditing(false)}
        onSave={onSavePayload}
      />
    </View>
  );
}
