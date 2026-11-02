import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, nativeUi } from '@/constants/theme';
import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  TouchableWithoutFeedback,
  ScrollView,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Modal,
} from 'react-native';
import {
  X,
  Mic,
  Pause,
  Play,
  Square,
  RotateCcw,
  Check,
  Lightbulb,
  AlertCircle,
} from 'lucide-react-native';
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
import { newUuid } from '@/database/ids';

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
const BAR_COUNT = 32;
const IDLE_BARS = Array.from({ length: BAR_COUNT }, () => 0.12);

const SUGGESTED_TOPICS = [
  'Estado de ánimo',
  'Medicación administrada',
  'Comidas e hidratación',
  'Incidencias del turno',
  'Pendientes para el siguiente turno',
];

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
    return 0.2 + Math.random() * 0.7;
  }
  const clamped = Math.max(-55, Math.min(0, metering));
  const normalized = (clamped + 55) / 55;
  return Math.max(0.14, Math.min(1, 0.14 + normalized * 0.86));
}

function summarizeBars(history: number[]): number[] {
  if (history.length === 0) {
    return Array.from({ length: BAR_COUNT }, () => 0.25 + Math.random() * 0.5);
  }
  if (history.length <= BAR_COUNT) {
    const padded = [...history];
    while (padded.length < BAR_COUNT) {
      padded.push(history[history.length - 1] ?? 0.25);
    }
    return padded;
  }
  const step = history.length / BAR_COUNT;
  return Array.from({ length: BAR_COUNT }, (_, idx) => {
    const start = Math.floor(idx * step);
    const end = Math.max(start + 1, Math.floor((idx + 1) * step));
    let sum = 0;
    for (let i = start; i < end; i += 1) {
      sum += history[i] ?? 0.2;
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

export default function TurnoverRecordModal({
  visible,
  onClose,
  onSave,
}: TurnoverRecordModalProps) {
  const insets = useSafeAreaInsets();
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

  // Reset player position when preview playback reaches the end
  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [playerStatus.didJustFinish, player]);

  const stopRecordingSession = useCallback(async () => {
    if (isStoppingRef.current) return;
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
        return;
      }
      setRecordedUri(uri);
      setBars(IDLE_BARS);
      setRecordedBars(summarizeBars(meteringHistoryRef.current));
      setStatus('recorded');
    } catch (err) {
      console.error('[TurnoverRecordModal] Error stopping recording:', err);
      setErrorMessage('Error al finalizar la grabación.');
      setStatus('idle');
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

  // Pulse animation around the mic button while recording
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

  if (!visible) {
    return null;
  }

  const handleClose = async () => {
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

  const handleMainButton = async () => {
    setErrorMessage(null);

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

  const handleStop = async () => {
    await stopRecordingSession();
  };

  const handleDiscard = async () => {
    await resetState(true);
  };

  const handleTogglePlay = () => {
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
  };

  const handleSave = async () => {
    if (!recordedUri || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);

    let permanentUri: string | null = null;
    try {
      if (playerStatus.playing) {
        player.pause();
      }
      permanentUri = await persistAudioFileLocally(recordedUri);
      await onSave({
        audioUri: permanentUri,
        durationSeconds: Math.max(1, elapsed),
      });
      // Temp preview is disposable; permanent file is owned by the DB/upload worker.
      if (permanentUri !== recordedUri) {
        deleteTempAudioFile(recordedUri);
      }
      await resetState(false);
      onClose();
    } catch (err) {
      console.error('[TurnoverRecordModal] Error saving audio file:', err);
      // Avoid orphaning the permanent copy when the WatermelonDB write fails.
      if (permanentUri && permanentUri !== recordedUri) {
        deleteTempAudioFile(permanentUri);
      }
      setErrorMessage('Error al guardar el archivo de audio en el dispositivo.');
      setIsSaving(false);
    }
  };

  const isRecording = status === 'recording';
  const isRecorded = status === 'recorded';
  const isPlaying = playerStatus.playing;
  const canStop = (status === 'recording' || status === 'paused') && elapsed > 0;

  const statusLabel = {
    idle: 'Pulsa el micrófono para empezar',
    recording: 'Grabando...',
    paused: 'Grabación en pausa',
    recorded: 'Grabación lista',
  }[status];

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  const displayedBars = isRecorded ? recordedBars : bars;
  const playbackDuration = playerStatus.duration > 0 ? playerStatus.duration : elapsed;
  const playbackPosition = Math.min(elapsed, Math.floor(playerStatus.currentTime || 0));
  const playbackProgress =
    isRecorded && playbackDuration > 0
      ? Math.min(1, (playerStatus.currentTime || 0) / playbackDuration)
      : 0;

  return (
    <Modal transparent visible animationType="slide" onRequestClose={handleClose}>
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        ]}
      >
        {/* Backdrop */}
        <TouchableWithoutFeedback onPress={handleClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        {/* Sheet */}
        <View style={[styles.sheet, { paddingBottom: Math.max(32, insets.bottom) }]}>
          <View style={styles.handle} />

          {/* Title row */}
          <View style={styles.headerRow}>
            <View style={styles.titleGroup}>
              <View style={styles.titleIcon}>
                <Mic size={18} color="#7c3aed" />
              </View>
              <View>
                <Text style={styles.title}>Traspaso de turno</Text>
                <Text style={styles.subtitle}>Graba un resumen de voz del turno</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar modal"
              style={styles.closeButton}
              onPress={handleClose}
            >
              <X size={18} color="#64748b" />
            </Pressable>
          </View>

          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            {/* Error Banner */}
            {errorMessage && (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color="#be123c" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {/* Recorder card */}
            <View style={styles.recorderCard}>
              {/* Status pill */}
              <View style={[styles.statusPill, isRecording && styles.statusPillRecording]}>
                <View
                  style={[
                    styles.statusDot,
                    isRecording && styles.statusDotRecording,
                    isRecorded && styles.statusDotRecorded,
                  ]}
                />
                <Text style={[styles.statusText, isRecording && styles.statusTextRecording]}>
                  {statusLabel}
                </Text>
              </View>

              {/* Timer */}
              <Text style={styles.timer}>
                {isRecorded && isPlaying
                  ? formatDuration(playbackPosition)
                  : formatDuration(elapsed)}
              </Text>
              <Text style={styles.timerHint}>Máximo {formatDuration(MAX_DURATION_SECONDS)}</Text>

              {/* Waveform */}
              <View style={styles.waveform}>
                {displayedBars.map((height, index) => {
                  const isPlayed = isRecorded && index / BAR_COUNT < playbackProgress;
                  return (
                    <View
                      key={index}
                      style={[
                        styles.waveBar,
                        { height: `${Math.round(height * 100)}%` },
                        isRecording && styles.waveBarActive,
                        isRecorded && (isPlayed ? styles.waveBarPlayed : styles.waveBarRecorded),
                      ]}
                    />
                  );
                })}
              </View>

              {/* Controls */}
              {isRecorded ? (
                <View style={styles.controlsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Descartar y volver a grabar"
                    style={styles.secondaryControl}
                    onPress={handleDiscard}
                  >
                    <RotateCcw size={20} color="#64748b" />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isPlaying ? 'Pausar reproducción' : 'Reproducir grabación'}
                    style={styles.playButton}
                    onPress={handleTogglePlay}
                  >
                    {isPlaying ? (
                      <Pause size={28} color="#ffffff" fill="#ffffff" />
                    ) : (
                      <Play size={28} color="#ffffff" fill="#ffffff" style={{ marginLeft: 3 }} />
                    )}
                  </Pressable>

                  <View style={styles.controlSpacer} />
                </View>
              ) : (
                <View style={styles.controlsRow}>
                  <View style={styles.controlSpacer} />

                  <View style={styles.micWrapper}>
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.micPulse,
                        { opacity: pulseOpacity, transform: [{ scale: pulseScale }] },
                      ]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isRecording ? 'Pausar grabación' : 'Iniciar grabación'}
                      style={[styles.micButton, isRecording && styles.micButtonRecording]}
                      onPress={handleMainButton}
                    >
                      {isRecording ? (
                        <Pause size={30} color="#ffffff" fill="#ffffff" />
                      ) : (
                        <Mic size={30} color="#ffffff" />
                      )}
                    </Pressable>
                  </View>

                  {canStop ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Finalizar grabación"
                      style={styles.secondaryControl}
                      onPress={handleStop}
                    >
                      <Square size={18} color="#e11d48" fill="#e11d48" />
                    </Pressable>
                  ) : (
                    <View style={styles.controlSpacer} />
                  )}
                </View>
              )}

              <Text style={styles.controlsHint}>
                {isRecorded
                  ? 'Escucha la grabación antes de guardarla'
                  : canStop
                    ? 'Pulsa ■ para finalizar la grabación'
                    : 'Habla con claridad y cerca del micrófono'}
              </Text>
            </View>

            {/* Suggested topics */}
            <View style={styles.tipsCard}>
              <View style={styles.tipsHeader}>
                <Lightbulb size={16} color="#b45309" />
                <Text style={styles.tipsTitle}>Qué mencionar en el traspaso</Text>
              </View>
              <View style={styles.tagsRow}>
                {SUGGESTED_TOPICS.map((topic) => (
                  <View key={topic} style={styles.tag}>
                    <Text style={styles.tagText}>{topic}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Save button */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Guardar traspaso"
              disabled={!isRecorded || isSaving}
              style={[
                styles.submitButton,
                isRecorded && !isSaving ? styles.submitButtonActive : styles.submitButtonDisabled,
              ]}
              onPress={handleSave}
            >
              {isRecorded && <Check size={18} color="#ffffff" strokeWidth={2.6} />}
              <Text
                style={[
                  styles.submitButtonText,
                  isRecorded && !isSaving
                    ? styles.submitButtonTextActive
                    : styles.submitButtonTextDisabled,
                ]}
              >
                {isSaving ? 'Guardando...' : 'Guardar traspaso'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    zIndex: 999,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheet: {
    ...nativeUi.sheet,
    maxHeight: '92%',
    elevation: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  handle: {
    ...nativeUi.sheetHandle,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  titleIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  title: {
    ...nativeUi.sheetTitle,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  closeButton: {
    ...nativeUi.closeButton,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: '#be123c',
  },
  recorderCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#f3e8ff',
    backgroundColor: '#faf5ff',
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e9d5ff',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusPillRecording: {
    borderColor: '#fecdd3',
    backgroundColor: '#fff1f2',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#a78bfa',
    marginRight: 7,
  },
  statusDotRecording: {
    backgroundColor: '#f43f5e',
  },
  statusDotRecorded: {
    backgroundColor: '#22c55e',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b21a8',
  },
  statusTextRecording: {
    color: '#be123c',
  },
  timer: {
    fontSize: 44,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 14,
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  timerHint: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  waveform: {
    height: 56,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 22,
    paddingHorizontal: 4,
  },
  waveBar: {
    width: 4,
    borderRadius: 2,
    backgroundColor: '#ddd6fe',
  },
  waveBarActive: {
    backgroundColor: '#8b5cf6',
  },
  waveBarRecorded: {
    backgroundColor: '#c4b5fd',
  },
  waveBarPlayed: {
    backgroundColor: '#7c3aed',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 24,
  },
  controlSpacer: {
    width: 48,
    height: 48,
  },
  secondaryControl: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micWrapper: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micPulse: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#f43f5e',
  },
  micButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#4c1d95',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  micButtonRecording: {
    backgroundColor: '#e11d48',
    shadowColor: '#881337',
  },
  playButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#4c1d95',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  controlsHint: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 16,
    textAlign: 'center',
  },
  tipsCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fef3c7',
    backgroundColor: '#fffbeb',
    padding: 14,
    marginBottom: 18,
  },
  tipsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  tipsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#92400e',
    marginLeft: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#78350f',
  },
  submitButton: {
    ...nativeUi.submitButton,
    flexDirection: 'row',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  submitButtonActive: {
    backgroundColor: colors.primary,
  },
  submitButtonDisabled: {
    backgroundColor: '#e2e8f0',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  submitButtonTextActive: {
    color: '#ffffff',
  },
  submitButtonTextDisabled: {
    color: '#64748b',
  },
});
