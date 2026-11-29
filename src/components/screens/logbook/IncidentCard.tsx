import { Text, View } from 'react-native';
import { AlertCircle, Stethoscope } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Card, type BadgeTone } from '@/components/ds';
import { formatLogbookEntryMeta } from '@/domain/logbook';
import { t as i18nT } from '@/i18n/core';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import AttachmentStrip from './AttachmentStrip';
import type { IncidentItem, IncidentSeverityKey, LogbookAttachmentItem } from './types';

interface IncidentCardProps {
  item: IncidentItem;
  onOpenAttachment?: (
    attachments: LogbookAttachmentItem[],
    index: number,
    meta: { authorName: string; entryTime: string },
  ) => void;
}

export const SEVERITY_CONFIG: Record<
  IncidentSeverityKey,
  {
    label: string;
    dsTone: BadgeTone;
  }
> = {
  LOW: {
    get label() {
      return i18nT('logbook:severities.low');
    },
    dsTone: 'brand',
  },
  MEDIUM: {
    get label() {
      return i18nT('logbook:severities.medium');
    },
    dsTone: 'warning',
  },
  HIGH: {
    get label() {
      return i18nT('logbook:severities.high');
    },
    dsTone: 'warning',
  },
  CRITICAL: {
    get label() {
      return i18nT('logbook:severities.critical');
    },
    dsTone: 'danger',
  },
};

export default function IncidentCard({ item, onOpenAttachment }: IncidentCardProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const config = SEVERITY_CONFIG[item.severity] ?? SEVERITY_CONFIG.LOW;
  const severityDisplay = item.severityLabel || config.label;
  const typeDisplay = item.typeLabel || item.type;
  const timeDisplay = item.dateStr || item.time || '';
  const meta = formatLogbookEntryMeta(item.userName, timeDisplay);
  const attachments = item.attachments ?? [];

  return (
    <Card variant="outlined" className="rounded-card">
      <View className="flex-row items-start gap-3">
        <View className="mt-0.5 shrink-0">
          <AlertCircle
            size={iconSizes.md}
            color={theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
        </View>

        <View className="min-w-0 flex-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
              {t('incidentCard.title', { type: typeDisplay })}
            </Text>
            <Badge label={severityDisplay} tone={config.dsTone} className="px-2.5 py-0.5" />
          </View>

          {item.requiresMedicalAttention ? (
            <View className="mt-2 self-start flex-row items-center gap-1 rounded-pill bg-red-50 px-2.5 py-0.5">
              <Stethoscope
                size={11}
                color={theme.status.danger}
                strokeWidth={iconStrokes.regular}
              />
              <Text className="font-sans-medium text-[11px] leading-[15px] text-red-700">
                {t('incidentCard.medicalAttention')}
              </Text>
            </View>
          ) : null}

          <Text className="mt-1.5 font-sans text-[13px] leading-[19px] text-ink">
            {item.description}
          </Text>

          {attachments.length > 0 ? (
            <AttachmentStrip
              attachments={attachments}
              onOpenAttachment={(index) =>
                onOpenAttachment?.(attachments, index, {
                  authorName: item.userName,
                  entryTime: timeDisplay,
                })
              }
            />
          ) : null}

          {meta ? (
            <Text className="mt-2.5 font-sans-medium text-[11px] leading-[15px] text-ink-muted">
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
