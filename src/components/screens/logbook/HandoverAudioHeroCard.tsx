import { useCallback } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Mic, Pause, Play } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Card, DualRoleGradientSurface, IconBadge } from '@/components/ds';
import type { AudioUrlType } from '@/database/models/HandoverAudio';
import { formatHandoverAudioDuration } from '@/domain/handoverExtraction';
import { useHandoverAudioPlayback } from '@/hooks/useHandoverAudioPlayback';
import { iconStrokes, radii, useRoleTheme } from '@/theme';

export type HandoverAudioHeroCardProps = {
  audioId: string;
  audioUrl: string;
  localAudioPath: string | null;
  urlType: AudioUrlType;
  authorName: string;
  recordedLabel: string | null;
  dualRole?: boolean;
};

/**
 * Top audio playback + context card for the Handover Detail screen.
 * Reuses the offline-first caching flow and pill play/pause control from `TurnoverCard`.
 */
export default function HandoverAudioHeroCard({
  audioId,
  audioUrl,
  localAudioPath,
  urlType,
  authorName,
  recordedLabel,
  dualRole = false,
}: HandoverAudioHeroCardProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const {
    hasAudioSource,
    isPlaying,
    isResolvingUrl,
    offlineError,
    duration,
    currentTime,
    togglePlay,
    pause,
  } = useHandoverAudioPlayback({
    audioId,
    audioUrl,
    localAudioPath,
    urlType,
  });

  useFocusEffect(
    useCallback(() => {
      return () => {
        pause();
      };
    }, [pause]),
  );

  const durationLabel = formatHandoverAudioDuration(duration);
  const elapsedSeconds = Math.max(0, Math.floor(currentTime || 0));
  const elapsedLabel = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  const playbackMetaLabel = !hasAudioSource
    ? t('playback.unavailable')
    : isPlaying && durationLabel
      ? `${elapsedLabel} / ${durationLabel}`
      : durationLabel
        ? t('playback.duration', { duration: durationLabel })
        : t('playback.ready');

  const authorMeta = [authorName, recordedLabel].filter(Boolean).join(' · ');

  const content = (
    <View className="gap-3" style={{ position: 'relative', zIndex: 1 }}>
      <View className="flex-row items-center gap-3">
        <IconBadge
          size={40}
          tone="neutral"
          className="shrink-0 bg-surface"
          icon={<Mic size={19} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
        />

        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="font-sans-semibold text-[15px] leading-[21px] text-ink">
            {t('playback.heroTitle')}
          </Text>
          {authorMeta ? (
            <Text className="font-sans text-[13px] leading-[18px] text-ink-muted" numberOfLines={2}>
              {authorMeta}
            </Text>
          ) : null}
        </View>
      </View>

      {offlineError ? (
        <Text className="font-sans text-[12px] leading-[17px] text-red-700">
          {t('playback.offlineError')}
        </Text>
      ) : null}

      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <Text
          style={{ fontVariant: ['tabular-nums'] }}
          className="min-w-0 flex-1 font-sans-medium text-[12px] leading-[16px] text-ink-muted"
        >
          {playbackMetaLabel}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? t('playback.pauseA11y') : t('playback.playA11y')}
          disabled={!hasAudioSource || isResolvingUrl}
          hitSlop={6}
          onPress={() => {
            void togglePlay();
          }}
          style={({ pressed }) => [
            { transform: [{ scale: pressed && hasAudioSource && !isResolvingUrl ? 0.96 : 1 }] },
          ]}
          className={[
            'min-h-[36px] flex-row items-center gap-1.5 rounded-pill px-4 py-1.5 disabled:opacity-50',
            isPlaying ? 'bg-brand-dark' : 'border border-brand-border/60 bg-surface',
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
              'font-sans-medium text-[13px] leading-[17px]',
              isPlaying ? 'text-white' : 'text-brand-dark',
            ].join(' ')}
          >
            {isResolvingUrl
              ? t('playback.loading')
              : isPlaying
                ? t('playback.pause')
                : t('playback.listen')}
          </Text>
        </Pressable>
      </View>
    </View>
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
        {content}
      </DualRoleGradientSurface>
    );
  }

  return (
    <Card variant="soft" className="p-4">
      {content}
    </Card>
  );
}
