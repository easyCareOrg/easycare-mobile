import { useCallback, useEffect, useMemo, useState } from 'react';
import { File } from 'expo-file-system';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { AudioUrlType } from '@/database/models/HandoverAudio';
import { resolveAndCacheHandoverAudio } from '@/services/handoverAudioUploadWorker';

const DEFAULT_OFFLINE_ERROR_MESSAGE =
  'Sin conexión: este audio aún no está descargado en el dispositivo.';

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

export type UseHandoverAudioPlaybackParams = {
  audioId: string;
  audioUrl: string | null | undefined;
  localAudioPath: string | null | undefined;
  urlType: AudioUrlType | null | undefined;
  onOfflineError?: (message: string) => void;
};

/**
 * Shared offline-first handover audio resolution and playback hook used across
 * Home (`LatestHandoverAudioCard`), Logbook (`TurnoverCard`), and Detail (`HandoverAudioHeroCard`).
 */
export function useHandoverAudioPlayback({
  audioId,
  audioUrl,
  localAudioPath,
  urlType,
  onOfflineError,
}: UseHandoverAudioPlaybackParams) {
  const preferredLocalUri = useMemo(() => {
    if (localCacheExists(localAudioPath)) {
      return localAudioPath ?? null;
    }
    if (urlType === 'LOCAL' && localCacheExists(audioUrl)) {
      return audioUrl ?? null;
    }
    return null;
  }, [localAudioPath, audioUrl, urlType]);

  const basePlayableUri = preferredLocalUri || audioUrl || null;
  const [signedUrlOverride, setSignedUrlOverride] = useState<string | null>(null);
  const [prevBaseUri, setPrevBaseUri] = useState(basePlayableUri);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [offlineError, setOfflineError] = useState(false);

  if (basePlayableUri !== prevBaseUri) {
    setPrevBaseUri(basePlayableUri);
    setSignedUrlOverride(null);
    setOfflineError(false);
  }

  const playableUri = signedUrlOverride ?? basePlayableUri;
  const player = useAudioPlayer(playableUri, { updateInterval: 250 });
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (!preferredLocalUri && audioId) {
      void resolveAndCacheHandoverAudio(audioId);
    }
  }, [audioId, preferredLocalUri]);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [playerStatus.didJustFinish, player]);

  const pause = useCallback(() => {
    try {
      player.pause();
    } catch {
      // Ignore pause errors if the native player already released
    }
  }, [player]);

  const hasAudioSource = Boolean(audioUrl || localAudioPath);

  const togglePlay = useCallback(async () => {
    if (!hasAudioSource) {
      return;
    }

    if (playerStatus.playing) {
      player.pause();
      return;
    }

    if (preferredLocalUri) {
      setOfflineError(false);
      if (preferredLocalUri !== playableUri) {
        setSignedUrlOverride(null);
        player.replace(preferredLocalUri);
      }
      player.play();
      return;
    }

    setIsResolvingUrl(true);
    let resolvedUri: string | null = null;
    try {
      resolvedUri = await resolveAndCacheHandoverAudio(audioId);
    } finally {
      setIsResolvingUrl(false);
    }

    if (!resolvedUri) {
      setOfflineError(true);
      onOfflineError?.(DEFAULT_OFFLINE_ERROR_MESSAGE);
      return;
    }

    setOfflineError(false);
    if (resolvedUri !== playableUri) {
      setSignedUrlOverride(resolvedUri);
      player.replace(resolvedUri);
    }
    player.play();
  }, [
    audioId,
    hasAudioSource,
    onOfflineError,
    playableUri,
    player,
    playerStatus.playing,
    preferredLocalUri,
  ]);

  return {
    hasAudioSource,
    isPlaying: playerStatus.playing,
    isResolvingUrl,
    offlineError,
    duration: playerStatus.duration,
    currentTime: playerStatus.currentTime,
    togglePlay,
    pause,
  };
}
