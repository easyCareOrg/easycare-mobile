import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ChevronRight, Mic, Pause, Play } from 'lucide-react-native';
import { Badge, Card, DualRoleGradientSurface, type BadgeTone } from '@/components/ds';
import type { AudioProcessingStatus } from '@/database/models/HandoverAudio';
import { formatLogbookEntryMeta } from '@/domain/logbook';
import { useHandoverAudioPlayback } from '@/hooks/useHandoverAudioPlayback';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import type { TurnoverItem } from './types';

interface TurnoverCardProps {
  item: TurnoverItem;
  pendingReviewCount?: number;
  dualRole?: boolean;
}

const ACTIONABLE_STATUS_BADGE: Partial<
  Record<AudioProcessingStatus, { label: string; tone: BadgeTone }>
> = {
  PENDING: { label: 'Pendiente de subir', tone: 'warning' },
  UPLOADING: { label: 'Subiendo…', tone: 'brand' },
  UPLOADED: { label: 'En cola…', tone: 'brand' },
  PROCESSING: { label: 'Transcribiendo…', tone: 'brand' },
  EXTRACTING: { label: 'Extrayendo…', tone: 'brand' },
  ERROR: { label: 'Error al procesar', tone: 'danger' },
};

function getPendingTranscriptionMessage(status: AudioProcessingStatus): string {
  switch (status) {
    case 'ERROR':
      return 'No se pudo procesar el audio.';
    case 'EXTRACTING':
      return 'Generando resumen y borradores a partir de la transcripción…';
    case 'PROCESSING':
      return 'Transcribiendo el audio en el servidor…';
    case 'UPLOADED':
      return 'Audio subido al servidor. En cola para transcripción…';
    case 'UPLOADING':
      return 'Subiendo audio al servidor…';
    case 'COMPLETED':
      return 'Procesamiento completado. Abre el detalle para revisar.';
    case 'PENDING':
    default:
      return 'Audio guardado localmente. La transcripción estará disponible tras procesarse.';
  }
}

export default function TurnoverCard({
  item,
  pendingReviewCount = 0,
  dualRole = false,
}: TurnoverCardProps) {
  const router = useRouter();
  const theme = useRoleTheme();
  const {
    isPlaying,
    isResolvingUrl,
    offlineError: offlinePlaybackError,
    togglePlay,
  } = useHandoverAudioPlayback({
    audioId: item.id,
    audioUrl: item.audioUrl,
    localAudioPath: item.localAudioPath,
    urlType: item.urlType,
  });

  const statusBadge = ACTIONABLE_STATUS_BADGE[item.processingStatus];
  const previewText = item.summary?.trim() || item.excerpt?.trim() || null;
  const meta = formatLogbookEntryMeta(item.userName, item.time);

  const innerContent = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir detalle del traspaso"
      onPress={() => router.push({ pathname: '/handover-detail', params: { id: item.id } } as Href)}
      className="gap-2.5 active:opacity-85"
      style={{ position: 'relative', zIndex: 1 }}
    >
      <View className="flex-row items-start gap-3">
        <View className="mt-0.5 shrink-0">
          <Mic size={iconSizes.md - 1} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        </View>

        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink">
              Traspaso de turno
            </Text>
            <ChevronRight size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          </View>

          {statusBadge || pendingReviewCount > 0 ? (
            <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
              {statusBadge ? (
                <Badge
                  label={statusBadge.label}
                  tone={statusBadge.tone}
                  className="px-2.5 py-0.5"
                />
              ) : null}
              {pendingReviewCount > 0 ? (
                <Badge
                  label={`${pendingReviewCount} por revisar`}
                  tone="warning"
                  className="px-2.5 py-0.5"
                />
              ) : null}
            </View>
          ) : null}

          {offlinePlaybackError ? (
            <Text className="mt-1.5 font-sans text-[12px] leading-[17px] text-red-700">
              Sin conexión: este audio aún no está descargado en el dispositivo.
            </Text>
          ) : null}

          {previewText ? (
            <Text
              numberOfLines={3}
              className="mt-1.5 font-serif-medium-italic text-[14px] leading-[20px] text-ink"
            >
              {previewText}
            </Text>
          ) : (
            <Text className="mt-1.5 font-sans text-[12px] leading-[18px] text-ink-muted">
              {getPendingTranscriptionMessage(item.processingStatus)}
            </Text>
          )}
        </View>
      </View>

      <View className="flex-row items-center justify-between gap-3 pl-[35px]">
        <Text className="flex-1 font-sans-medium text-[11px] leading-[15px] text-ink-muted">
          {meta}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isPlaying ? 'Pausar audio de traspaso' : 'Reproducir audio de traspaso'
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
            'min-h-[32px] flex-row items-center gap-1.5 rounded-pill px-3 py-1 disabled:opacity-60',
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
              size={13}
              color={theme.brand.onPrimary}
              fill={theme.brand.onPrimary}
              strokeWidth={iconStrokes.regular}
            />
          ) : (
            <Play
              size={13}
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
            {isResolvingUrl ? 'Cargando…' : isPlaying ? 'Pausar' : 'Escuchar'}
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
