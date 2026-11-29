import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Mic, Pause, Play } from 'lucide-react-native';
import { Card, DualRoleGradientSurface } from '@/components/ds';
import type { HandoverAudioSummaryItem } from '@/domain/caregiverHome';
import { useHandoverAudioPlayback } from '@/hooks/useHandoverAudioPlayback';
import { t as translate } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { dateToTime } from '@/utils/time';

function formatAudioDuration(seconds: number | undefined): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const totalSeconds = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

function isSameCalendarDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function isYesterdayCalendarDay(date: Date, now: Date): boolean {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return isSameCalendarDay(date, yesterday);
}

function formatRecordedDateTime(
  value: Date | number | string | null | undefined,
  durationLabel: string | null,
): string {
  if (!value) {
    return durationLabel
      ? translate('home:handoverAudio.availableWithDuration', { duration: durationLabel })
      : translate('home:handoverAudio.available');
  }
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return durationLabel
      ? translate('home:handoverAudio.availableWithDuration', { duration: durationLabel })
      : translate('home:handoverAudio.available');
  }

  const now = new Date();
  const timeStr = dateToTime(date);
  let dayStr: string;

  if (isSameCalendarDay(date, now)) {
    dayStr = translate('home:handoverAudio.today');
  } else if (isYesterdayCalendarDay(date, now)) {
    dayStr = translate('home:handoverAudio.yesterday');
  } else {
    dayStr = date.toLocaleDateString(getDateBcp47Tag(), {
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
    });
  }

  const dateAndTime = `${dayStr} · ${timeStr}`;
  return durationLabel ? `${dateAndTime} · ${durationLabel}` : dateAndTime;
}

function formatHandoverPreview(audio: HandoverAudioSummaryItem): string | null {
  const summary = audio.summaryText?.trim();
  if (summary) {
    return summary;
  }
  const excerpt = audio.transcriptionText?.trim();
  if (excerpt) {
    return excerpt;
  }
  if (
    audio.processingStatus === 'PROCESSING' ||
    audio.processingStatus === 'EXTRACTING' ||
    audio.processingStatus === 'UPLOADING'
  ) {
    return translate('home:handoverAudio.processing');
  }
  return null;
}

type LatestHandoverAudioCardProps = {
  audio: HandoverAudioSummaryItem;
  dualRole?: boolean;
  onOpenDetail: () => void;
  onOfflineError: (message: string) => void;
};

/**
 * Handover audio card following Figma `Tarjeta Bitacora coordinador` (node 628:815):
 * clean thin-stroke Mic icon, title, italic quote excerpt, timestamp, and high-contrast
 * inline play/pause pill control.
 */
export function LatestHandoverAudioCard({
  audio,
  dualRole = false,
  onOpenDetail,
  onOfflineError,
}: LatestHandoverAudioCardProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['home', 'common']);
  const { isPlaying, isResolvingUrl, offlineError, duration, togglePlay } =
    useHandoverAudioPlayback({
      audioId: audio.id,
      audioUrl: audio.audioUrl,
      localAudioPath: audio.localAudioPath,
      urlType: audio.urlType,
      onOfflineError,
    });

  const durationLabel = formatAudioDuration(duration);
  const dateTimeLabel = formatRecordedDateTime(audio.recordedAt, durationLabel);
  const previewText = formatHandoverPreview(audio);

  const innerContent = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('handoverAudio.openDetailA11y')}
      onPress={onOpenDetail}
      className="gap-3 active:opacity-85"
      style={{ position: 'relative', zIndex: 1 }}
    >
      <View className="flex-row items-start gap-3">
        <View className="mt-0.5 shrink-0">
          <Mic size={iconSizes.md - 2} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        </View>

        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink">
              {t('handoverAudio.title')}
            </Text>
            <ChevronRight size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          </View>

          {offlineError ? (
            <Text className="mt-1 font-sans text-[12px] leading-[17px] text-amber-700">
              {t('handoverAudio.offlineError')}
            </Text>
          ) : previewText ? (
            <Text
              className="mt-1 font-serif-medium-italic text-[14px] leading-[20px] text-ink"
              numberOfLines={2}
            >
              {previewText}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="flex-row items-center justify-between gap-3 pl-[34px]">
        <Text className="flex-1 font-sans-medium text-[12px] leading-[16px] text-ink-muted">
          {dateTimeLabel}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isPlaying ? t('handoverAudio.pauseA11y') : t('handoverAudio.playA11y')
          }
          disabled={isResolvingUrl}
          hitSlop={6}
          onPress={(event) => {
            event.stopPropagation?.();
            void togglePlay();
          }}
          style={({ pressed }) => [
            { transform: [{ scale: pressed && !isResolvingUrl ? 0.96 : 1 }] },
          ]}
          className={[
            'min-h-[34px] flex-row items-center gap-1.5 rounded-pill px-3.5 py-1.5 disabled:opacity-60',
            isPlaying ? 'bg-brand-dark' : dualRole ? 'bg-surface' : 'bg-brand-soft',
          ].join(' ')}
        >
          {isResolvingUrl ? (
            <ActivityIndicator
              size="small"
              color={isPlaying ? theme.brand.onPrimary : theme.brand.dark}
            />
          ) : isPlaying ? (
            <Pause
              size={14}
              color={theme.brand.onPrimary}
              fill={theme.brand.onPrimary}
              strokeWidth={iconStrokes.regular}
            />
          ) : (
            <Play
              size={14}
              color={theme.brand.dark}
              fill={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          )}
          <Text
            className={[
              'font-sans-medium text-[12px] leading-[16px]',
              isPlaying ? 'text-white' : 'text-brand-dark',
            ].join(' ')}
          >
            {isResolvingUrl
              ? t('common:status.loading')
              : isPlaying
                ? t('handoverAudio.pause')
                : t('handoverAudio.listen')}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );

  if (dualRole) {
    return (
      // TODO(dual-role-gradient): provisional, revisar estilo final
      <DualRoleGradientSurface
        tone="soft"
        borderRadius={radii.card}
        className="p-4"
        style={{ borderWidth: 1.5, borderColor: theme.brand.border }}
      >
        {innerContent}
      </DualRoleGradientSurface>
    );
  }

  return (
    <Card variant="outlined" className="rounded-card">
      {innerContent}
    </Card>
  );
}

type EmptyHandoverAudioCardProps = {
  onRecordPress?: () => void;
};

export function EmptyHandoverAudioCard({ onRecordPress }: EmptyHandoverAudioCardProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('home');

  return (
    <Card
      variant="muted"
      onPress={onRecordPress}
      accessibilityLabel={t('handoverAudio.recordFirstA11y')}
      className="flex-row items-start gap-3 px-4 py-4"
    >
      <View className="mt-0.5 shrink-0">
        <Mic size={iconSizes.md - 2} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="font-sans-medium text-[15px] leading-[21px] text-ink">
          {t('handoverAudio.title')}
        </Text>
        <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink-muted">
          {t('handoverAudio.empty')}
        </Text>
      </View>
      {onRecordPress ? (
        <View className="mt-0.5 shrink-0">
          <ChevronRight size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
        </View>
      ) : null}
    </Card>
  );
}
