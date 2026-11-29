import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Activity,
  Check,
  ClipboardCheck,
  FileText,
  Pencil,
  Pill,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, IconBadge } from '@/components/ds';
import type { HandoverExtraction } from '@/database/models/HandoverExtraction';
import { DOSE_STATUS_LABELS, type DoseOutcome } from '@/domain/emar';
import {
  getExtractionStatusVisual,
  getExtractionTypeLabel,
  parsePayload,
  type HandoverExtractionType,
  type IncidentPayload,
  type MedicationLogPayload,
  type TaskPayload,
  type VitalSignPayload,
} from '@/domain/handoverExtraction';
import { isConfirmableExtractionType } from '@/domain/handoverExtractionHandlers';
import { formatVitalUnit } from '@/domain/logbook';
import { iconStrokes, palette, useRoleTheme } from '@/theme';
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

type ActiveAction = 'confirm' | 'dismiss' | 'recover' | null;

function ExtractionTypeIcon({ type, color }: { type: HandoverExtractionType; color: string }) {
  const iconProps = { size: 18, color, strokeWidth: iconStrokes.regular };
  switch (type) {
    case 'TASK':
      return <ClipboardCheck {...iconProps} />;
    case 'INCIDENT':
      return <TriangleAlert {...iconProps} />;
    case 'MEDICATION_LOG':
      return <Pill {...iconProps} />;
    case 'VITAL_SIGN':
      return <Activity {...iconProps} />;
    case 'NOTE':
    default:
      return <FileText {...iconProps} />;
  }
}

function summarize(extraction: HandoverExtraction, t: TFunction<'logbook'>): string {
  const type = extraction.type as HandoverExtractionType;
  if (type === 'TASK') {
    const p = parsePayload<TaskPayload>(extraction.payloadJson);
    return `${p.title ?? t('extraction.fallback.task')}${p.notes ? ` — ${p.notes}` : ''}`;
  }
  if (type === 'INCIDENT') {
    const p = parsePayload<IncidentPayload>(extraction.payloadJson);
    const typeLabel =
      INCIDENT_TYPES.find((item) => item.key === p.type)?.label ??
      p.type ??
      t('extraction.fallback.incident');
    const severityLabel =
      INCIDENT_SEVERITIES.find((s) => s.key === p.severity)?.label ?? p.severity ?? '';
    return `${typeLabel}${severityLabel ? ` · ${severityLabel}` : ''}: ${p.description ?? ''}`;
  }
  if (type === 'MEDICATION_LOG') {
    const p = parsePayload<MedicationLogPayload>(extraction.payloadJson);
    const outcomeLabel =
      DOSE_STATUS_LABELS[(p.outcome as DoseOutcome) ?? 'ADMINISTERED'] ?? p.outcome;
    return `${p.medicationName ?? t('extraction.fallback.medication')} · ${outcomeLabel}${p.reason ? ` — ${p.reason}` : ''}`;
  }
  if (type === 'VITAL_SIGN') {
    const p = parsePayload<VitalSignPayload>(extraction.payloadJson);
    const label =
      VITAL_SIGN_TYPES.find((item) => item.key === p.vitalType)?.label ??
      p.vitalType ??
      t('extraction.fallback.vital');
    const secondary = p.valueSecondary != null ? `/${p.valueSecondary}` : '';
    return `${label}: ${p.valuePrimary}${secondary} ${formatVitalUnit(p.unit ?? '')}`.trim();
  }
  return extraction.sourceExcerpt ?? t('extraction.fallback.draft');
}

export default function ExtractionDraftCard({
  extraction,
  canReview,
  busy = false,
  onConfirm,
  onDismiss,
  onRecover,
  onSavePayload,
}: Props) {
  const { t } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
  const [editing, setEditing] = useState(false);
  const [lastAction, setLastAction] = useState<ActiveAction>(null);

  const extractionType = extraction.type as HandoverExtractionType;
  const confirmable = isConfirmableExtractionType(extractionType);
  const statusVisual = getExtractionStatusVisual(extraction.status);
  const typeLabel = getExtractionTypeLabel(extractionType) ?? extraction.type;
  const { payloadJson, sourceExcerpt } = extraction;
  const summary = useMemo(
    () => summarize(extraction, t),
    // WatermelonDB mutates model fields in place on the same reference; track columns explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extraction, extractionType, payloadJson, sourceExcerpt, t],
  );

  const showPendingActions = canReview && extraction.status === 'PENDING_REVIEW';
  const showRecoverAction = canReview && confirmable && extraction.status === 'DUPLICATE';
  const hasActions = showPendingActions || showRecoverAction;
  const isDismissed = extraction.status === 'DISMISSED';

  const iconColor = statusVisual.isActionable ? theme.brand.dark : theme.neutral.muted;
  const excerpt = extraction.sourceExcerpt?.trim();
  const showExcerpt = Boolean(excerpt && !(extractionType === 'NOTE' && excerpt === summary));

  return (
    <Card
      variant={statusVisual.isActionable ? 'outlined' : 'muted'}
      className={statusVisual.isActionable ? 'gap-3 rounded-card' : 'gap-2.5 rounded-card'}
    >
      <View className="flex-row items-start gap-3">
        <IconBadge
          size={36}
          tone={statusVisual.isActionable ? 'brand' : 'neutral'}
          className={statusVisual.isActionable ? 'mt-0.5 shrink-0' : 'mt-0.5 shrink-0 bg-surface'}
          icon={<ExtractionTypeIcon type={extractionType} color={iconColor} />}
        />

        <View className="min-w-0 flex-1 gap-1.5">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text
              className={[
                'shrink font-sans-semibold text-[11px] uppercase tracking-wider',
                statusVisual.isActionable ? 'text-brand-dark' : 'text-ink-muted',
              ].join(' ')}
            >
              {typeLabel}
            </Text>

            {statusVisual.tone === 'success' ? (
              <View
                style={{ backgroundColor: palette.status.successSoft }}
                className="self-start rounded-pill px-2.5 py-0.5"
              >
                <Text
                  style={{ color: palette.status.success }}
                  className="font-sans-medium text-[11px] leading-[15px]"
                >
                  {statusVisual.label}
                </Text>
              </View>
            ) : (
              <Badge
                label={statusVisual.label}
                tone={statusVisual.tone}
                className={[
                  'px-2.5 py-0.5',
                  !statusVisual.isActionable && statusVisual.tone === 'neutral' ? 'bg-surface' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                textClassName="text-[11px] leading-[15px]"
              />
            )}
          </View>

          <Text
            className={[
              'font-sans-medium text-[15px] leading-[21px]',
              isDismissed ? 'text-ink-muted line-through' : 'text-ink',
            ].join(' ')}
          >
            {summary}
          </Text>

          {showExcerpt ? (
            <View className="mt-0.5 border-l-2 border-brand-border pl-2.5">
              <Text
                className="font-sans text-[12px] leading-[18px] text-ink-muted"
                numberOfLines={3}
              >
                “{excerpt}”
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {hasActions ? (
        <View className="flex-row flex-wrap items-center gap-2 border-t border-brand-border/40 pt-3">
          {showPendingActions ? (
            <>
              {confirmable ? (
                <>
                  <Button
                    label={t('common:actions.confirm')}
                    variant="primary"
                    size="sm"
                    loading={busy && lastAction === 'confirm'}
                    disabled={busy}
                    leftIcon={
                      <Check
                        size={14}
                        color={theme.brand.onPrimary}
                        strokeWidth={iconStrokes.active}
                      />
                    }
                    onPress={() => {
                      setLastAction('confirm');
                      onConfirm();
                    }}
                  />
                  <Button
                    label={t('common:actions.edit')}
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    leftIcon={
                      <Pencil
                        size={14}
                        color={theme.neutral.ink}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    onPress={() => setEditing(true)}
                  />
                </>
              ) : null}

              <Button
                label={t('extraction.actions.dismiss')}
                variant="danger"
                size="sm"
                loading={busy && lastAction === 'dismiss'}
                disabled={busy}
                leftIcon={
                  <X size={14} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
                }
                onPress={() => {
                  setLastAction('dismiss');
                  onDismiss();
                }}
              />
            </>
          ) : null}

          {showRecoverAction ? (
            <Button
              label={t('extraction.actions.recover')}
              variant="brand"
              size="sm"
              loading={busy && lastAction === 'recover'}
              disabled={busy}
              leftIcon={
                <RotateCcw size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                setLastAction('recover');
                onRecover();
              }}
            />
          ) : null}
        </View>
      ) : null}

      {confirmable ? (
        <ExtractionEditModal
          visible={editing}
          type={extractionType}
          payloadJson={extraction.payloadJson}
          onClose={() => setEditing(false)}
          onSave={onSavePayload}
        />
      ) : null}
    </Card>
  );
}
