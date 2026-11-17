import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { File } from 'expo-file-system';
import { useRouter, type Href } from 'expo-router';
import { Mic, Play, Pause, Smartphone, Cloud } from 'lucide-react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { AudioProcessingStatus } from '@/database/models/HandoverAudio';
import { resolveAndCacheHandoverAudio } from '@/services/handoverAudioUploadWorker';
import type { TurnoverItem } from './types';

interface TurnoverCardProps {
  item: TurnoverItem;
  pendingReviewCount?: number;
}

const STATUS_BADGE: Record<
  AudioProcessingStatus,
  { label: string; bgClass: string; textClass: string; dotColor: string }
> = {
  PENDING: {
    label: 'Pendiente de subir',
    bgClass: 'bg-amber-100/90',
    textClass: 'text-amber-800',
    dotColor: '#d97706',
  },
  UPLOADING: {
    label: 'Subiendo...',
    bgClass: 'bg-sky-100/90',
    textClass: 'text-sky-800',
    dotColor: '#0284c7',
  },
  UPLOADED: {
    label: 'Subido al servidor',
    bgClass: 'bg-indigo-100/90',
    textClass: 'text-indigo-800',
    dotColor: '#4f46e5',
  },
  PROCESSING: {
    label: 'Transcribiendo...',
    bgClass: 'bg-purple-100/90',
    textClass: 'text-purple-800',
    dotColor: '#7c3aed',
  },
  EXTRACTING: {
    label: 'Extrayendo...',
    bgClass: 'bg-violet-100/90',
    textClass: 'text-violet-800',
    dotColor: '#6d28d9',
  },
  COMPLETED: {
    label: 'Completado',
    bgClass: 'bg-emerald-100/90',
    textClass: 'text-emerald-800',
    dotColor: '#059669',
  },
  ERROR: {
    label: 'Error',
    bgClass: 'bg-rose-100/90',
    textClass: 'text-rose-800',
    dotColor: '#e11d48',
  },
};

function getPendingTranscriptionMessage(status: AudioProcessingStatus): string {
  switch (status) {
    case 'ERROR':
      return 'No se pudo procesar el audio.';
    case 'EXTRACTING':
      return 'Generando resumen y borradores a partir de la transcripción...';
    case 'PROCESSING':
      return 'Transcribiendo el audio en el servidor...';
    case 'UPLOADED':
      return 'Audio subido al servidor. En cola para transcripción...';
    case 'UPLOADING':
      return 'Subiendo audio al servidor...';
    case 'COMPLETED':
      return 'Procesamiento completado. Abre el detalle para revisar.';
    case 'PENDING':
    default:
      return 'Audio guardado localmente. La transcripción estará disponible tras procesarse en el servidor.';
  }
}

function localCacheExists(uri: string | null | undefined): boolean {
  if (!uri || !uri.startsWith('file://')) {
    return false;
  }
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export default function TurnoverCard({ item, pendingReviewCount = 0 }: TurnoverCardProps) {
  const router = useRouter();
  const preferredLocalUri = useMemo(() => {
    if (localCacheExists(item.localAudioPath)) {
      return item.localAudioPath;
    }
    if (item.urlType === 'LOCAL' && localCacheExists(item.audioUrl)) {
      return item.audioUrl;
    }
    return null;
  }, [item.localAudioPath, item.audioUrl, item.urlType]);
  const hasLocalCache = preferredLocalUri != null;

  const basePlayableUri = preferredLocalUri || item.audioUrl || null;
  const [signedUrlOverride, setSignedUrlOverride] = useState<string | null>(null);
  const [prevBaseUri, setPrevBaseUri] = useState(basePlayableUri);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [offlinePlaybackError, setOfflinePlaybackError] = useState(false);

  // Reset signed URL when the local/synced source URI changes (React render-time adjust).
  if (basePlayableUri !== prevBaseUri) {
    setPrevBaseUri(basePlayableUri);
    setSignedUrlOverride(null);
    setOfflinePlaybackError(false);
  }

  const playableUri = signedUrlOverride ?? basePlayableUri;

  const player = useAudioPlayer(playableUri, { updateInterval: 250 });
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (!preferredLocalUri && item.id) {
      void resolveAndCacheHandoverAudio(item.id);
    }
  }, [item.id, preferredLocalUri]);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [playerStatus.didJustFinish, player]);

  const handleTogglePlay = async () => {
    if (!item.audioUrl && !item.localAudioPath) return;

    if (playerStatus.playing) {
      player.pause();
      return;
    }

    // Prefer the on-device cache so playback works offline after upload.
    if (preferredLocalUri) {
      setOfflinePlaybackError(false);
      if (preferredLocalUri !== playableUri) {
        setSignedUrlOverride(null);
        player.replace(preferredLocalUri);
      }
      player.play();
      return;
    }

    // No local file: resolve and cache from Cloudinary (needs network).
    setIsResolvingUrl(true);
    let resolvedUri: string | null = null;
    try {
      resolvedUri = await resolveAndCacheHandoverAudio(item.id);
    } finally {
      setIsResolvingUrl(false);
    }

    if (!resolvedUri) {
      setOfflinePlaybackError(true);
      return;
    }

    setOfflinePlaybackError(false);
    if (resolvedUri !== playableUri) {
      setSignedUrlOverride(resolvedUri);
      player.replace(resolvedUri);
    }
    player.play();
  };

  const badge = STATUS_BADGE[item.processingStatus] ?? STATUS_BADGE.PENDING;
  const storageLabel = hasLocalCache ? (item.urlType === 'REMOTE' ? 'Offline' : 'Local') : 'Remoto';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir detalle del traspaso"
      onPress={() => router.push({ pathname: '/handover-detail', params: { id: item.id } } as Href)}
      className="mb-3 rounded-2xl border border-purple-200/80 bg-purple-50/50 p-4 shadow-sm shadow-purple-100 active:opacity-95"
    >
      {/* Top row */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 mr-2">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-purple-100/90">
            <Mic size={20} color="#7c3aed" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-800">Traspaso de turno</Text>
            <Text className="mt-0.5 text-xs text-slate-400">
              {item.userName} · {item.time}
            </Text>
          </View>
        </View>

        {/* Audio play/pause button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            playerStatus.playing ? 'Pausar audio de traspaso' : 'Reproducir audio de traspaso'
          }
          disabled={isResolvingUrl}
          onPress={(e) => {
            e.stopPropagation?.();
            void handleTogglePlay();
          }}
          className="h-9 w-9 items-center justify-center rounded-full bg-purple-200/80 active:bg-purple-300"
        >
          {isResolvingUrl ? (
            <ActivityIndicator size="small" color="#6b21a8" />
          ) : playerStatus.playing ? (
            <Pause size={15} color="#6b21a8" fill="#6b21a8" />
          ) : (
            <Play size={15} color="#6b21a8" fill="#6b21a8" className="ml-0.5" />
          )}
        </Pressable>
      </View>

      {/* Lifecycle status & storage location row */}
      <View className="mt-2.5 flex-row flex-wrap items-center gap-1.5">
        <View className={`flex-row items-center rounded-full px-2.5 py-0.5 ${badge.bgClass}`}>
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: badge.dotColor,
              marginRight: 5,
            }}
          />
          <Text className={`text-[11px] font-semibold ${badge.textClass}`}>{badge.label}</Text>
        </View>

        <View className="flex-row items-center rounded-full bg-slate-200/70 px-2.5 py-0.5">
          {hasLocalCache ? (
            <Smartphone size={11} color="#475569" />
          ) : (
            <Cloud size={11} color="#475569" />
          )}
          <Text className="ml-1 text-[11px] font-medium text-slate-600">{storageLabel}</Text>
        </View>

        {pendingReviewCount > 0 ? (
          <View className="flex-row items-center rounded-full bg-amber-100/90 px-2.5 py-0.5">
            <Text className="text-[11px] font-semibold text-amber-800">
              {pendingReviewCount} por revisar
            </Text>
          </View>
        ) : null}
      </View>

      {/* Pill tags */}
      {item.tags.length > 0 && (
        <View className="my-2.5 flex-row flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <View key={tag} className="rounded-full bg-purple-100/80 px-2.5 py-0.5">
              <Text className="text-[11px] font-medium text-purple-800">{tag}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Excerpt text or status message */}
      {offlinePlaybackError ? (
        <Text className="mt-2 rounded-lg bg-amber-100/80 px-2.5 py-1.5 text-xs font-medium text-amber-800">
          Sin conexión: este audio aún no está descargado en el dispositivo.
        </Text>
      ) : null}

      {item.excerpt ? (
        <>
          <Text className="mt-2 text-xs leading-5 text-purple-950" numberOfLines={3}>
            {item.excerpt}
          </Text>
          <Text className="mt-1 text-xs font-semibold text-purple-700">Ver detalle →</Text>
        </>
      ) : (
        <Text className="mt-2 text-xs italic leading-5 text-slate-500">
          {getPendingTranscriptionMessage(item.processingStatus)}
        </Text>
      )}
    </Pressable>
  );
}
