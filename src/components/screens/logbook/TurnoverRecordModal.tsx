import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AlertCircle, Mic, Pause, Play, Send, Trash2, X } from 'lucide-react-native';
import {
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { newUuid } from '@/database/ids';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';

type RecordingModalStatus = 'idle' | 'recording' | 'paused' | 'recorded';

export interface TurnoverSavePayload {
  audioUri: string;
  durationSeconds: number;
}

interface TurnoverRecordModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (payload: TurnoverSavePayload) => void | Promise<void>;
}

const MAX_DURATION_SECONDS = 5 * 60;
const BAR_COUNT = 28;
const IDLE_BARS = Array.from({ length: BAR_COUNT }, () => 0.16);

const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};

function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function normalizeMetering(metering?: number): number {
  if (typeof metering !== 'number' || !Number.isFinite(metering)) {
    return 0.25 + Math.random() * 0.65;
  }
  const clamped = Math.max(-55, Math.min(0, metering));
  const normalized = (clamped + 55) / 55;
  return Math.max(0.18, Math.min(1, 0.18 + normalized * 0.82));
}

function summarizeBars(history: number[]): number[] {
  if (history.length === 0) {
    return Array.from({ length: BAR_COUNT }, () => 0.3 + Math.random() * 0.45);
  }
  if (history.length <= BAR_COUNT) {
    const padded = [...history];
    while (padded.length < BAR_COUNT) {
      padded.push(history[history.length - 1] ?? 0.3);
    }
    return padded;
  }
  const step = history.length / BAR_COUNT;
  return Array.from({ length: BAR_COUNT }, (_, idx) => {
    const start = Math.floor(idx * step);
    const end = Math.max(start + 1, Math.floor((idx + 1) * step));
    let sum = 0;
    for (let i = start; i < end; i += 1) {
      sum += history[i] ?? 0.25;
    }
    return sum / (end - start);
  });
}

async function persistAudioFileLocally(tempUri: string): Promise<string> {
  if (Platform.OS === 'web' || !tempUri.startsWith('file://')) {
    return tempUri;
  }
  const audioDir = new Directory(Paths.document, 'handover-audios');
  if (!audioDir.exists) {
    audioDir.create({ intermediates: true, idempotent: true });
  }

  const sourceFile = new File(tempUri);
  const ext = sourceFile.extension || '.m4a';
  const targetFile = new File(audioDir, `handover-${newUuid()}${ext}`);
  // Copy (not move) so a failed DB save can discard the permanent copy and keep the temp preview.
  await sourceFile.copy(targetFile);
  return targetFile.uri;
}

function deleteTempAudioFile(uri: string | null) {
  if (!uri || Platform.OS === 'web' || !uri.startsWith('file://')) {
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore file cleanup errors
  }
}

/**
 * Handover voice recorder sheet matching Figma `Bitácora CUIDADOR DEF` (node 498:2104):
 * clean header, brand-soft recorder card, status pill, tabular timer, role waveform,
 * and Trash · Yellow Center Control · Send action row.
 */
export default function TurnoverRecordModal({
  visible,
  onClose,
  onSave,
}: TurnoverRecordModalProps) {
  const theme = useRoleTheme();

  const [status, setStatus] = useState<RecordingModalStatus>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>(IDLE_BARS);
  const [recordedBars, setRecordedBars] = useState<number[]>(IDLE_BARS);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const meteringHistoryRef = useRef<number[]>([]);
  const isStoppingRef = useRef(false);
  const [pulse] = useState(() => new Animated.Value(0));

  const recorder = useAudioRecorder(RECORDING_OPTIONS, (recStatus) => {
    if (recStatus.hasError && recStatus.error) {
      setErrorMessage(`Error de grabación: ${recStatus.error}`);
    }
  });

  const player = useAudioPlayer(recordedUri, { updateInterval: 200 });
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [playerStatus.didJustFinish, player]);

  const stopRecordingSession = useCallback(async (): Promise<string | null> => {
    if (isStoppingRef.current) return null;
    isStoppingRef.current = true;
    try {
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const uri = recorder.uri ?? recorder.getStatus().url;
      if (!uri) {
        setErrorMessage('No se pudo obtener el archivo de audio grabado.');
        setStatus('idle');
        return null;
      }
      setRecordedUri(uri);
      setBars(IDLE_BARS);
      setRecordedBars(summarizeBars(meteringHistoryRef.current));
      setStatus('recorded');
      return uri;
    } catch (err) {
      console.error('[TurnoverRecordModal] Error stopping recording:', err);
      setErrorMessage('Error al finalizar la grabación.');
      setStatus('idle');
      return null;
    } finally {
      isStoppingRef.current = false;
    }
  }, [recorder]);

  // Live timer + waveform updates during recording
  useEffect(() => {
    if (status !== 'recording') return;

    const timer = setInterval(() => {
      const nativeDurationSec = Math.floor((recorder.getStatus().durationMillis ?? 0) / 1000);
      setElapsed((prev) => {
        const next = Math.max(prev + 1, nativeDurationSec);
        if (next >= MAX_DURATION_SECONDS) {
          void stopRecordingSession();
          return MAX_DURATION_SECONDS;
        }
        return next;
      });
    }, 1000);

    const wave = setInterval(() => {
      const currentMetering = recorder.getStatus().metering;
      const level = normalizeMetering(currentMetering);
      meteringHistoryRef.current.push(level);
      setBars((prev) => [...prev.slice(1), level]);
    }, 160);

    return () => {
      clearInterval(timer);
      clearInterval(wave);
    };
  }, [status, recorder, stopRecordingSession]);

  // Subtle pulse halo around the yellow center button while recording
  useEffect(() => {
    if (status !== 'recording') {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [status, pulse]);

  const resetState = useCallback(
    async (cleanupTempFile: boolean) => {
      try {
        if (playerStatus.playing) {
          player.pause();
        }
      } catch {
        // Ignore player pause errors
      }

      try {
        if (recorder.isRecording || status === 'recording' || status === 'paused') {
          await recorder.stop();
          await setAudioModeAsync({
            allowsRecording: false,
            playsInSilentMode: true,
          });
        }
      } catch {
        // Ignore recorder stop errors
      }

      if (cleanupTempFile && recordedUri) {
        deleteTempAudioFile(recordedUri);
      }

      meteringHistoryRef.current = [];
      setStatus('idle');
      setElapsed(0);
      setBars(IDLE_BARS);
      setRecordedBars(IDLE_BARS);
      setRecordedUri(null);
      setErrorMessage(null);
      setIsSaving(false);
    },
    [player, playerStatus.playing, recordedUri, recorder, status],
  );

  const handleClose = async () => {
    if (isSaving) return;
    await resetState(true);
    onClose();
  };

  const ensurePermissions = async (): Promise<boolean> => {
    try {
      const current = await getRecordingPermissionsAsync();
      if (current.granted) {
        return true;
      }
      const requested = await requestRecordingPermissionsAsync();
      if (requested.granted) {
        return true;
      }
      setErrorMessage(
        'Permiso de micrófono denegado. Actívalo en los ajustes del dispositivo para poder grabar.',
      );
      return false;
    } catch (err) {
      console.error('[TurnoverRecordModal] Permission error:', err);
      setErrorMessage('No se pudieron verificar los permisos del micrófono.');
      return false;
    }
  };

  const handleCenterButton = async () => {
    if (isSaving) return;
    setErrorMessage(null);

    if (status === 'recorded') {
      if (!recordedUri) return;
      try {
        if (playerStatus.playing) {
          player.pause();
        } else {
          player.play();
        }
      } catch (err) {
        console.error('[TurnoverRecordModal] Playback error:', err);
        setErrorMessage('No se pudo reproducir el audio grabado.');
      }
      return;
    }

    if (status === 'idle') {
      const hasPermission = await ensurePermissions();
      if (!hasPermission) return;

      try {
        meteringHistoryRef.current = [];
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setStatus('recording');
      } catch (err) {
        console.error('[TurnoverRecordModal] Error starting recording:', err);
        setErrorMessage('No se pudo iniciar la grabación de audio.');
      }
    } else if (status === 'paused') {
      try {
        recorder.record();
        setStatus('recording');
      } catch (err) {
        console.error('[TurnoverRecordModal] Error resuming recording:', err);
        setErrorMessage('No se pudo reanudar la grabación.');
      }
    } else if (status === 'recording') {
      try {
        recorder.pause();
        setStatus('paused');
        setBars(IDLE_BARS);
      } catch (err) {
        console.error('[TurnoverRecordModal] Error pausing recording:', err);
        setErrorMessage('No se pudo pausar la grabación.');
      }
    }
  };

  const handleDiscard = async () => {
    if (status === 'idle' || isSaving) return;
    await resetState(true);
  };

  const handlePreviewRecorded = async () => {
    if (status !== 'paused' || elapsed <= 0 || isSaving) return;
    setErrorMessage(null);
    await stopRecordingSession();
  };

  const handleSend = async () => {
    if (isSaving || status === 'idle' || (status !== 'recorded' && elapsed <= 0)) {
      return;
    }
    setIsSaving(true);
    setErrorMessage(null);

    let sourceUri = recordedUri;
    let permanentUri: string | null = null;
    try {
      if (status === 'recording' || status === 'paused') {
        sourceUri = await stopRecordingSession();
      }
      if (!sourceUri) {
        setIsSaving(false);
        return;
      }
      if (playerStatus.playing) {
        player.pause();
      }

      permanentUri = await persistAudioFileLocally(sourceUri);
      await onSave({
        audioUri: permanentUri,
        durationSeconds: Math.max(1, elapsed),
      });
      if (permanentUri !== sourceUri) {
        deleteTempAudioFile(sourceUri);
      }
      await resetState(false);
      onClose();
    } catch (err) {
      console.error('[TurnoverRecordModal] Error saving audio file:', err);
      if (permanentUri && permanentUri !== sourceUri) {
        deleteTempAudioFile(permanentUri);
      }
      setErrorMessage('Error al guardar el archivo de audio en el dispositivo.');
      setIsSaving(false);
    }
  };

  const isRecording = status === 'recording';
  const isPaused = status === 'paused';
  const isRecorded = status === 'recorded';
  const isPlaying = playerStatus.playing;
  const canDiscard = status !== 'idle' && !isSaving;
  const canSend = !isSaving && (isRecorded ? Boolean(recordedUri) : elapsed > 0);

  const statusLabel = {
    idle: 'Listo para grabar',
    recording: 'Grabando...',
    paused: 'En pausa',
    recorded: 'Grabación lista',
  }[status];

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.48] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] });

  const displayedBars = isRecorded ? recordedBars : bars;
  const playbackDuration = playerStatus.duration > 0 ? playerStatus.duration : elapsed;
  const playbackPosition = Math.min(elapsed, Math.floor(playerStatus.currentTime || 0));
  const playbackProgress =
    isRecorded && playbackDuration > 0
      ? Math.min(1, (playerStatus.currentTime || 0) / playbackDuration)
      : 0;

  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.45)';

  return (
    <BottomSheetModal
      visible={visible}
      dismissDisabled={isSaving}
      onClose={() => {
        void handleClose();
      }}
      backdropColor={backdropColor}
      keyboardAvoiding={false}
      sheetStyle={{
        backgroundColor: theme.neutral.surface,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingTop: 12,
        paddingHorizontal: 20,
      }}
    >
      {/* Drag handle */}
      <View className="mb-6 h-[7px] w-[46px] self-center rounded-full bg-check-border/35" />

      {/* Header row matching Figma 498:2112 */}
      <View className="mb-7 flex-row items-center justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-3">
          <View className="w-6 items-center justify-center">
            <Mic size={iconSizes.md} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[18px] leading-[22px] text-brand-dark">
              Traspaso de turno
            </Text>
            <Text className="mt-1 font-sans text-[12px] leading-[16px] text-ink-muted">
              Graba un audio con el resumen de hoy
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar modal"
          disabled={isSaving}
          hitSlop={10}
          onPress={() => {
            void handleClose();
          }}
          className="h-9 w-9 items-center justify-center rounded-full active:opacity-65 disabled:opacity-40"
        >
          <X size={22} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      {/* Error banner */}
      {errorMessage ? (
        <View
          accessibilityRole="alert"
          className="mb-4 flex-row items-center gap-2 rounded-compact border border-red-200 bg-red-50 px-3 py-2.5"
        >
          <AlertCircle size={16} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
          <Text className="flex-1 font-sans text-[12px] leading-[17px] text-red-700">
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {/* Main lavender/brand-soft recorder card matching Figma 498:2133 */}
      <View className="mb-3 items-center gap-6 rounded-card bg-brand-soft px-4 py-7">
        {/* White status pill */}
        <View className="flex-row items-center gap-1.5 rounded-pill bg-surface px-3.5 py-1.5">
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: isRecorded ? theme.status.success : theme.brand.dark,
            }}
          />
          <Text className="font-sans-medium text-[12px] leading-[16px] text-ink">
            {statusLabel}
          </Text>
        </View>

        {/* Bold tabular timer */}
        <View className="items-center">
          <Text
            style={styles.timerTabular}
            className="font-sans-semibold text-[40px] leading-[48px] text-ink"
          >
            {isRecorded && isPlaying ? formatDuration(playbackPosition) : formatDuration(elapsed)}
          </Text>
          {status === 'idle' ? (
            <Text className="mt-1 font-sans text-[11px] leading-[15px] text-ink-muted">
              Máximo {formatDuration(MAX_DURATION_SECONDS)} · Pulsa el micrófono para empezar
            </Text>
          ) : null}
        </View>

        {/* Waveform bars */}
        <View className="h-[54px] w-full flex-row items-center justify-between px-1">
          {displayedBars.map((height, index) => {
            const isPlayed = isRecorded && index / BAR_COUNT < playbackProgress;
            const barColor = isRecording
              ? theme.brand.dark
              : isRecorded
                ? isPlayed
                  ? theme.brand.dark
                  : theme.brand.border
                : theme.brand.border;
            return (
              <View
                key={index}
                style={{
                  width: 4,
                  height: `${Math.round(height * 100)}%`,
                  borderRadius: 999,
                  backgroundColor: barColor,
                }}
              />
            );
          })}
        </View>

        {/* Bottom 3-control bar: Trash · Yellow center button · Send */}
        <View className="w-full max-w-[272px] flex-row items-center justify-between px-2 pt-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descartar grabación"
            disabled={!canDiscard}
            hitSlop={10}
            onPress={() => {
              void handleDiscard();
            }}
            className="h-12 w-12 items-center justify-center rounded-full active:opacity-65 disabled:opacity-30"
          >
            <Trash2 size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </Pressable>

          <View className="h-[64px] w-[64px] items-center justify-center">
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseHalo,
                {
                  backgroundColor: theme.accent.yellow,
                  opacity: pulseOpacity,
                  transform: [{ scale: pulseScale }],
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isRecorded
                  ? isPlaying
                    ? 'Pausar reproducción'
                    : 'Reproducir grabación'
                  : isRecording
                    ? 'Pausar grabación'
                    : isPaused
                      ? 'Reanudar grabación'
                      : 'Iniciar grabación'
              }
              disabled={isSaving}
              onPress={() => {
                void handleCenterButton();
              }}
              style={({ pressed }) => [
                {
                  width: 54,
                  height: 54,
                  borderRadius: 27,
                  backgroundColor: theme.accent.yellow,
                  transform: [{ scale: pressed && !isSaving ? 0.94 : 1 }],
                },
              ]}
              className="items-center justify-center disabled:opacity-50"
            >
              {isRecorded ? (
                isPlaying ? (
                  <Pause size={24} color={palette.neutral.surface} fill={palette.neutral.surface} />
                ) : (
                  <Play
                    size={24}
                    color={palette.neutral.surface}
                    fill={palette.neutral.surface}
                    style={{ marginLeft: 2 }}
                  />
                )
              ) : isRecording ? (
                <Pause size={24} color={palette.neutral.surface} fill={palette.neutral.surface} />
              ) : (
                <Mic size={24} color={palette.neutral.surface} strokeWidth={iconStrokes.active} />
              )}
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Guardar y enviar traspaso"
            disabled={!canSend}
            hitSlop={10}
            onPress={() => {
              void handleSend();
            }}
            className="h-12 w-12 items-center justify-center rounded-full active:opacity-65 disabled:opacity-30"
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={theme.brand.dark} />
            ) : (
              <Send size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            )}
          </Pressable>
        </View>

        {isPaused && elapsed > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escuchar grabación antes de enviar"
            disabled={isSaving}
            onPress={() => {
              void handlePreviewRecorded();
            }}
            className="rounded-pill bg-surface px-3.5 py-1.5 active:opacity-75"
          >
            <Text className="font-sans-medium text-[12px] leading-[16px] text-brand-dark">
              Escuchar antes de enviar
            </Text>
          </Pressable>
        ) : null}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  timerTabular: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
  pulseHalo: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
  },
});
