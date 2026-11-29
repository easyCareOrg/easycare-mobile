import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardList,
  Pill,
  TriangleAlert,
  WifiOff,
} from 'lucide-react-native';
import { Badge, Button, Card, IconBadge, NoticeBanner } from '@/components/ds';
import type { CareAlert } from '@/database/models';
import {
  formatNotificationDateTime,
  getNotificationPriorityMeta,
  getNotificationTypeMeta,
  type NotificationCategory,
} from '@/domain/notifications';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

export type AlertCardProps = {
  alert: CareAlert;
  isRead: boolean;
  expanded: boolean;
  elderlyName?: string | null;
  onToggleExpand: () => void;
  onToggleRead: () => void;
};

function renderCategoryIcon(category: NotificationCategory, color: string) {
  const iconProps = { size: 18, color, strokeWidth: iconStrokes.regular };
  switch (category) {
    case 'incident':
      return <TriangleAlert {...iconProps} />;
    case 'medication':
      return <Pill {...iconProps} />;
    case 'task':
      return <ClipboardList {...iconProps} />;
    default:
      return <Bell {...iconProps} />;
  }
}

function DetailRow({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <View className="flex-row items-start justify-between gap-3">
      <Text className="shrink-0 font-sans-medium text-[12px] leading-[17px] text-ink-muted">
        {label}
      </Text>
      <Text
        className={[
          'flex-1 text-right font-sans text-[13px] leading-[18px]',
          muted ? 'text-ink-muted' : 'text-ink',
        ].join(' ')}
      >
        {value}
      </Text>
    </View>
  );
}

export function AlertCard({
  alert,
  isRead,
  expanded,
  elderlyName,
  onToggleExpand,
  onToggleRead,
}: AlertCardProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('notifications');
  const priorityMeta = getNotificationPriorityMeta(alert.priority);
  const typeMeta = getNotificationTypeMeta(alert.type);
  const eventTimeLabel = formatNotificationDateTime(alert.eventAt);
  const receivedTimeLabel = formatNotificationDateTime(alert.receivedAt);

  const reasonText = alert.reason?.trim() || null;
  const caregiverText = alert.caregiverDisplayName?.trim() || null;

  const iconColor = priorityMeta.iconTone === 'danger' ? theme.status.danger : theme.neutral.ink;

  const isSoftSurface = !expanded && !isRead;

  return (
    <Card
      variant={isSoftSurface ? 'soft' : 'outlined'}
      className={expanded ? undefined : 'rounded-card'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${alert.title}. ${priorityMeta.label}. ${typeMeta.label}. ${
          isRead ? t('card.read') : t('card.unread')
        }. ${expanded ? t('card.collapseHint') : t('card.expandHint')}`}
        onPress={onToggleExpand}
        className="flex-row items-start gap-3 active:opacity-80"
      >
        <IconBadge
          size={36}
          tone={priorityMeta.iconTone}
          icon={renderCategoryIcon(typeMeta.category, iconColor)}
          className="mt-0.5 shrink-0"
        />

        <View className="min-w-0 flex-1">
          <View className="flex-row flex-wrap items-center gap-1.5">
            {!isRead ? <View className="h-2 w-2 rounded-full bg-brand-dark" /> : null}
            <Badge
              label={priorityMeta.label}
              tone={priorityMeta.badgeTone}
              className="px-2.5 py-0.5"
              textClassName="text-[11px] leading-[15px]"
            />
            {elderlyName ? (
              <Badge
                label={elderlyName}
                tone="neutral"
                className={isSoftSurface ? 'bg-surface px-2.5 py-0.5' : 'px-2.5 py-0.5'}
                textClassName="text-[11px] leading-[15px]"
              />
            ) : null}
            <Text className="font-sans-medium text-[11px] leading-[15px] text-ink-muted">
              {eventTimeLabel}
            </Text>
          </View>

          <Text
            className={[
              'mt-1.5 text-[15px] leading-[21px] text-ink',
              isRead ? 'font-sans-medium' : 'font-sans-semibold',
            ].join(' ')}
          >
            {alert.title}
          </Text>

          <Text
            className={[
              'mt-1 font-sans text-[13px] leading-[19px]',
              expanded ? 'text-ink' : 'text-ink-muted',
            ].join(' ')}
            numberOfLines={expanded ? undefined : 2}
          >
            {alert.body || t('card.notProvided')}
          </Text>
        </View>

        <View className="mt-1 shrink-0">
          {expanded ? (
            <ChevronUp size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          ) : (
            <ChevronDown size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          )}
        </View>
      </Pressable>

      {expanded ? (
        <View className="mt-3.5 gap-3 border-t border-brand-border/50 pt-3.5">
          {alert.connectivityUncertain ? (
            <NoticeBanner
              message={t('card.connectivityUncertain')}
              icon={
                <WifiOff
                  size={iconSizes.sm}
                  color={theme.neutral.ink}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
          ) : null}

          <View className="gap-2 rounded-compact bg-card-gray px-3.5 py-3">
            <DetailRow
              label={t('card.reason')}
              value={reasonText ?? t('card.notProvided')}
              muted={!reasonText}
            />
            <DetailRow
              label={t('card.caregiver')}
              value={caregiverText ?? t('card.notProvided')}
              muted={!caregiverText}
            />
            <DetailRow label={t('card.eventTime')} value={eventTimeLabel} />
            <DetailRow label={t('card.receivedTime')} value={receivedTimeLabel} />
          </View>

          <Button
            label={isRead ? t('card.markUnread') : t('card.markRead')}
            accessibilityLabel={isRead ? t('card.markUnread') : t('card.markRead')}
            variant="outline"
            size="sm"
            leftIcon={
              isRead ? (
                <Circle size={14} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
              ) : (
                <CheckCheck size={15} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
              )
            }
            onPress={onToggleRead}
          />
        </View>
      ) : null}
    </Card>
  );
}
