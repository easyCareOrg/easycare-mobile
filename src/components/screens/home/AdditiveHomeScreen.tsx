import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { File } from 'expo-file-system';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import {
  Activity,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  FilePlus,
  KeyRound,
  Mic,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  TriangleAlert,
  Users,
} from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '@/auth/AuthContext';
import IncidentModal from '@/components/screens/logbook/IncidentModal';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import TurnoverRecordModal, {
  type TurnoverSavePayload,
} from '@/components/screens/logbook/TurnoverRecordModal';
import VitalSignModal from '@/components/screens/logbook/VitalSignModal';
import type {
  IncidentSeverityKey,
  IncidentTypeKey,
  VitalSignTypeKey,
} from '@/components/screens/logbook/types';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { Elderly, HandoverAudio, Incident, VitalSign } from '@/database/models';
import { fetchElderlyIds } from '@/database/scope';
import { caregiverHomeSummary, type HandoverAudioSummaryItem } from '@/domain/caregiverHome';
import { formatDoseText } from '@/domain/medication';
import { parseList } from '@/domain/textList';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships } from '@/hooks/useCareMemberships';
import { useCaregiverReminderSync } from '@/hooks/useCaregiverReminderSync';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import {
  drainHandoverAudioUploads,
  resolveAndCacheHandoverAudio,
} from '@/services/handoverAudioUploadWorker';
import { dateToTime, formatTime, isoDateToDate } from '@/utils/time';

type Props = {
  canCoordinate: boolean;
  canCaregive: boolean;
};

function ageInYears(birthDate: string | null): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const birth = new Date(year, month - 1, day);
  const today = new Date();
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day ||
    birth > today
  ) {
    return null;
  }
  const birthdayPending =
    today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day);
  return today.getFullYear() - year - (birthdayPending ? 1 : 0);
}

function fullName(elderly: Elderly): string {
  return `${elderly.firstName} ${elderly.lastName}`.trim();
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
    return durationLabel ? `Audio disponible · ${durationLabel}` : 'Audio disponible';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return durationLabel ? `Audio disponible · ${durationLabel}` : 'Audio disponible';
  }

  const now = new Date();
  const timeStr = dateToTime(date);
  let dayStr: string;

  if (isSameCalendarDay(date, now)) {
    dayStr = 'Hoy';
  } else if (isYesterdayCalendarDay(date, now)) {
    dayStr = 'Ayer';
  } else {
    dayStr = date.toLocaleDateString('es-ES', {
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
    return 'Procesando traspaso...';
  }

  return null;
}

function LatestHandoverAudioRow({
  audio,
  onOpenDetail,
  onOfflineError,
}: {
  audio: HandoverAudioSummaryItem;
  onOpenDetail: () => void;
  onOfflineError: (message: string) => void;
}) {
  const preferredLocalUri = useMemo(() => {
    if (localCacheExists(audio.localAudioPath)) {
      return audio.localAudioPath ?? null;
    }
    if (audio.urlType === 'LOCAL' && localCacheExists(audio.audioUrl)) {
      return audio.audioUrl;
    }
    return null;
  }, [audio.localAudioPath, audio.audioUrl, audio.urlType]);

  const basePlayableUri = preferredLocalUri || audio.audioUrl || null;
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
    if (!preferredLocalUri && audio.id) {
      void resolveAndCacheHandoverAudio(audio.id);
    }
  }, [audio.id, preferredLocalUri]);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      void player.seekTo(0);
    }
  }, [playerStatus.didJustFinish, player]);

  const handleTogglePlay = async () => {
    if (!audio.audioUrl && !audio.localAudioPath) return;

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
      resolvedUri = await resolveAndCacheHandoverAudio(audio.id);
    } finally {
      setIsResolvingUrl(false);
    }

    if (!resolvedUri) {
      setOfflineError(true);
      onOfflineError('Sin conexión: este audio aún no está descargado en el dispositivo.');
      return;
    }

    setOfflineError(false);
    if (resolvedUri !== playableUri) {
      setSignedUrlOverride(resolvedUri);
      player.replace(resolvedUri);
    }
    player.play();
  };

  const durationLabel = formatAudioDuration(playerStatus.duration);
  const dateTimeLabel = formatRecordedDateTime(audio.recordedAt, durationLabel);
  const previewText = formatHandoverPreview(audio);

  return (
    <View className="flex-row items-center gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          playerStatus.playing
            ? 'Pausar último audio de relevo'
            : 'Reproducir último audio de relevo'
        }
        disabled={isResolvingUrl}
        onPress={() => {
          void handleTogglePlay();
        }}
        className="h-11 w-11 items-center justify-center rounded-full border border-teal-200 bg-teal-50 active:bg-teal-100"
      >
        {isResolvingUrl ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : playerStatus.playing ? (
          <Pause size={17} color={colors.primary} fill={colors.primary} />
        ) : (
          <Play size={17} color={colors.primary} fill={colors.primary} className="ml-0.5" />
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver detalle del traspaso"
        onPress={onOpenDetail}
        className="flex-1 flex-row items-center justify-between gap-2"
      >
        <View className="flex-1">
          <Text className="text-base font-bold text-slate-900">Último audio de relevo</Text>
          <Text className="mt-0.5 text-xs font-semibold text-teal-800">{dateTimeLabel}</Text>
          {offlineError ? (
            <Text className="mt-0.5 text-xs font-medium text-amber-700">
              Sin conexión para reproducir el audio remoto.
            </Text>
          ) : previewText ? (
            <Text className="mt-0.5 text-sm text-slate-500" numberOfLines={1}>
              {previewText}
            </Text>
          ) : null}
        </View>
        <ChevronRight size={18} color="#64748b" />
      </Pressable>
    </View>
  );
}

export default function AdditiveHomeScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const rawGradientId = useId();
  const svgGradientId = `caregiver-person-${rawGradientId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { activeElderly, activeElderlyId, isLoading: elderlyLoading } = useAvailableElderlies();
  const { activeCount: activeMembersCount } = useCareMemberships(
    canCoordinate ? activeElderlyId : null,
  );
  const todayTasks = useTodayTasks({ deleteExpiredRoutines: canCoordinate });
  const { dosesByElderly, isLoading: dosesLoading } = useTodayDoses();
  useCaregiverReminderSync(canCaregive);

  const [loadedAudios, setLoadedAudios] = useState<{
    elderlyId: string;
    records: HandoverAudio[];
  } | null>(null);

  useEffect(() => {
    if (!activeElderlyId) {
      return undefined;
    }
    const subscription = database
      .get<HandoverAudio>('handover_audios')
      .query(Q.where('elderly_id', activeElderlyId), Q.sortBy('recorded_at', Q.desc))
      .observeWithColumns([
        'audio_url',
        'local_audio_path',
        'url_type',
        'processing_status',
        'transcription_text',
        'summary_text',
        'extracted_tags',
        'recorded_at',
      ])
      .subscribe({
        next: (records) => {
          setLoadedAudios({ elderlyId: activeElderlyId, records });
        },
        error: (err) => {
          console.warn('[home] Error observing handover audios:', err);
          setLoadedAudios({ elderlyId: activeElderlyId, records: [] });
        },
      });
    return () => subscription.unsubscribe();
  }, [activeElderlyId]);

  const handoverAudios = useMemo(
    () =>
      activeElderlyId && loadedAudios?.elderlyId === activeElderlyId ? loadedAudios.records : [],
    [activeElderlyId, loadedAudios],
  );

  const [elderlyModalMode, setElderlyModalMode] = useState<'create' | 'edit' | null>(null);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [isVitalSignModalOpen, setIsVitalSignModalOpen] = useState(false);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [isTurnoverModalOpen, setIsTurnoverModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
  }) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast('Selecciona un adulto mayor antes de guardar.');
      return;
    }

    try {
      const collection = database.get<VitalSign>('vital_signs');
      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId)) {
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        }
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = user.userId;
          record.type = payload.type;
          record.valuePrimary = payload.primaryValue;
          record.valueSecondary = payload.secondaryValue;
          record.unit = payload.unit;
          record.measuredAt = new Date();
        });
      });
      setToast('Constante registrada con éxito.');
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save vital sign:', err);
      setToast('Error al guardar la constante.');
    }
  };

  const handleSaveIncident = async (payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
  }) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast('Selecciona un adulto mayor antes de guardar.');
      return;
    }

    try {
      const collection = database.get<Incident>('incidents');
      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId)) {
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        }
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = user.userId;
          record.type = payload.type;
          record.severity = payload.severity;
          record.description = payload.description;
          record.occurredAt = new Date();
          record.requiresMedicalAttention = payload.requiresMedicalAttention;
        });
      });
      setToast('Incidencia registrada con éxito.');
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save incident:', err);
      setToast('Error al guardar la incidencia.');
    }
  };

  const handleSaveTurnover = async (payload: TurnoverSavePayload) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast('Selecciona un adulto mayor antes de guardar.');
      return;
    }

    try {
      const collection = database.get<HandoverAudio>('handover_audios');
      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId)) {
          throw new Error('Este adulto mayor ya no está disponible en tu cuenta.');
        }
        await collection.create((record) => {
          record.elderlyId = targetElderlyId;
          record.caregiverId = user.userId;
          record.audioUrl = payload.audioUri;
          record.localAudioPath = payload.audioUri;
          record.urlType = 'LOCAL';
          record.processingStatus = 'PENDING';
          record.transcriptionText = null;
          record.summaryText = null;
          record.extractedTags = null;
          record.recordedAt = new Date();
        });
      });

      void drainHandoverAudioUploads();
      setToast('Traspaso de turno guardado en el dispositivo.');
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save handover audio:', err);
      setToast('Error al guardar el traspaso de turno.');
    }
  };

  const summary = activeElderly
    ? caregiverHomeSummary(
        activeElderly.id,
        todayTasks.tasks,
        dosesByElderly.get(activeElderly.id) ?? [],
        handoverAudios,
      )
    : null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  const dateLabel = isoDateToDate(todayTasks.today).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const formattedDate = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);

  const age = activeElderly ? ageInYears(activeElderly.birthDate) : null;
  const allergiesList = parseList(activeElderly?.allergies);
  const initials = activeElderly
    ? `${activeElderly.firstName.trim().charAt(0)}${activeElderly.lastName.trim().charAt(0)}`.toUpperCase() ||
      '?'
    : '';

  const isLoading = elderlyLoading || todayTasks.isLoading || dosesLoading;

  const nextMedicationSubtitle = summary?.pendingDose
    ? `Próxima toma: ${dateToTime(new Date(summary.pendingDose.scheduledTime))}`
    : 'Sin tomas pendientes hoy';

  return (
    <View className={ui.screen}>
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ElderlyFormModal
        visible={elderlyModalMode !== null}
        mode={elderlyModalMode ?? 'edit'}
        elderly={elderlyModalMode === 'edit' ? activeElderly : null}
        onSaved={() =>
          setToast(
            elderlyModalMode === 'create'
              ? 'Nuevo círculo de cuidado creado.'
              : 'Ficha médica actualizada.',
          )
        }
        onClose={() => setElderlyModalMode(null)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(`Te has unido al círculo de ${res.elderlyFirstName}.`)}
        onClose={() => setJoinCircleOpen(false)}
      />

      {canCaregive ? (
        <>
          <VitalSignModal
            visible={isVitalSignModalOpen}
            onClose={() => setIsVitalSignModalOpen(false)}
            onSave={handleSaveVitalSign}
          />

          <IncidentModal
            visible={isIncidentModalOpen}
            onClose={() => setIsIncidentModalOpen(false)}
            onSave={handleSaveIncident}
          />

          <TurnoverRecordModal
            visible={isTurnoverModalOpen}
            onClose={() => setIsTurnoverModalOpen(false)}
            onSave={handleSaveTurnover}
          />
        </>
      ) : null}

      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title={
            canCaregive ? `${greeting}${user?.firstName ? `, ${user.firstName}` : ''} 👋` : 'Inicio'
          }
          subtitle={canCaregive ? formattedDate : `Estado del cuidado · ${formattedDate}`}
        />

        {isLoading ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando información de cuidado…</Text>
          </View>
        ) : !activeElderly || !summary ? (
          <View className={`${ui.card} gap-3`}>
            <Text className="text-lg font-bold text-slate-900">
              {canCoordinate ? 'Aún no hay una persona asociada' : 'No tienes personas asignadas'}
            </Text>
            <Text className="text-base leading-6 text-slate-500">
              Crea un nuevo círculo de cuidado para un familiar mayor o únete a uno existente con un
              código QR o código temporal.
            </Text>
            <View className="mt-1 flex-row flex-wrap gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Añadir persona mayor"
                onPress={() => setElderlyModalMode('create')}
                className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 active:bg-teal-800"
              >
                <Plus size={16} color="#ffffff" />
                <Text className="text-xs font-bold text-white">Añadir persona</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Unirme con código o QR"
                onPress={() => setJoinCircleOpen(true)}
                className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 active:bg-slate-100"
              >
                <KeyRound size={16} color="#0f766e" />
                <Text className="text-xs font-bold text-slate-800">Unirme (QR / Código)</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            {canCaregive ? (
              <View
                key="caregiver-hero-card"
                collapsable={false}
                className="relative mt-1 overflow-hidden rounded-3xl bg-violet-700"
              >
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 0 }]}>
                  <Svg width="100%" height="100%">
                    <Defs>
                      <LinearGradient id={svgGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <Stop offset="0%" stopColor="#5b21b6" />
                        <Stop offset="100%" stopColor="#7c3aed" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill={`url(#${svgGradientId})`} />
                  </Svg>
                </View>

                <View
                  collapsable={false}
                  className="p-5"
                  style={{ position: 'relative', zIndex: 1 }}
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="flex-1 text-sm font-bold uppercase tracking-wide text-violet-200">
                      {canCoordinate ? 'Cuidando y coordinando hoy' : 'Persona a tu cargo hoy'}
                    </Text>
                    {canCoordinate ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Editar ficha médica de ${fullName(activeElderly)}`}
                        onPress={() => setElderlyModalMode('edit')}
                        className="flex-row items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 active:bg-white/30"
                      >
                        <Pencil size={13} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Editar ficha</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text accessibilityRole="header" className="mt-2 text-2xl font-bold text-white">
                    {fullName(activeElderly)}
                  </Text>

                  <View className="mt-3.5 flex-row flex-wrap gap-2">
                    {age !== null ? (
                      <View className="rounded-full bg-white/20 px-3 py-1.5">
                        <Text className="text-sm font-semibold text-white">{age} años</Text>
                      </View>
                    ) : null}
                    <View className="rounded-full bg-white/20 px-3 py-1.5">
                      <Text className="text-sm font-semibold text-white">
                        {activeElderly.bloodType?.trim()
                          ? `Grupo ${activeElderly.bloodType.trim()}`
                          : 'Grupo sanguíneo: no consta'}
                      </Text>
                    </View>
                    {allergiesList.length ? (
                      allergiesList.map((allergy, index) => (
                        <View
                          key={`${allergy}-${index}`}
                          className="flex-row items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5"
                        >
                          <TriangleAlert size={15} color="#ffffff" />
                          <Text className="shrink text-sm font-semibold text-white">
                            Alergias: {allergy}
                          </Text>
                        </View>
                      ))
                    ) : (
                      <Text className="text-sm leading-6 text-violet-100">
                        Alergias: no consta información.
                      </Text>
                    )}
                  </View>

                  {canCoordinate ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Gestionar miembros del círculo de cuidado"
                      onPress={() => router.push('/care-circle')}
                      className="mt-4 min-h-11 flex-row items-center justify-between rounded-2xl bg-white/15 px-4 py-2.5 active:bg-white/25"
                    >
                      <View className="flex-row items-center gap-2.5">
                        <Users size={18} color="#ffffff" />
                        <Text className="text-sm font-bold text-white">
                          Círculo de cuidado
                          {activeMembersCount > 0 ? ` · ${activeMembersCount} activos` : ''}
                        </Text>
                      </View>
                      <ChevronRight size={18} color="#ffffff" />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : (
              <View key="coordinator-hero-card" className={ui.card}>
                <View className="flex-row items-start gap-3">
                  <View className="h-16 w-16 items-center justify-center rounded-full bg-teal-700">
                    <Text className="text-2xl font-bold text-white">{initials}</Text>
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-start justify-between gap-2">
                      <Text
                        accessibilityRole="header"
                        className="flex-1 text-xl font-bold text-slate-900"
                      >
                        {fullName(activeElderly)}
                      </Text>
                      {canCoordinate ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Editar ficha médica de ${fullName(activeElderly)}`}
                          onPress={() => setElderlyModalMode('edit')}
                          className="flex-row items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 active:bg-slate-100"
                        >
                          <Pencil size={13} color="#0f766e" />
                          <Text className="text-xs font-bold text-teal-800">Editar ficha</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View className="mt-2 flex-row flex-wrap gap-2">
                      <View className="rounded-full bg-slate-100 px-3 py-1">
                        <Text className="text-sm font-semibold text-slate-600">
                          {age === null ? 'Edad: no consta' : `${age} años`}
                        </Text>
                      </View>
                      <View className="rounded-full bg-rose-50 px-3 py-1">
                        <Text className="text-sm font-semibold text-rose-700">
                          {activeElderly.bloodType?.trim()
                            ? `Grupo ${activeElderly.bloodType.trim()}`
                            : 'Grupo sanguíneo: no consta'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View className="mt-4 rounded-xl bg-amber-50 p-3">
                  <View className="flex-row items-center gap-2">
                    <TriangleAlert size={18} color="#92400e" />
                    <Text className="text-sm font-bold text-amber-800">Alergias registradas</Text>
                  </View>
                  <Text className="mt-1 text-base leading-6 text-amber-900">
                    {activeElderly.allergies?.trim() || 'No consta información sobre alergias.'}
                  </Text>
                </View>

                {canCoordinate ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Gestionar miembros del círculo de cuidado"
                    onPress={() => router.push('/care-circle')}
                    className="mt-4 min-h-12 flex-row items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 active:bg-teal-100"
                  >
                    <View className="flex-row items-center gap-2.5">
                      <Users size={18} color="#0f766e" />
                      <View>
                        <Text className="text-sm font-bold text-teal-900">
                          Círculo de cuidado y roles
                        </Text>
                        <Text className="text-xs text-teal-700">
                          {activeMembersCount > 0
                            ? `${activeMembersCount} miembros activos · Gestionar equipo`
                            : 'Gestionar miembros y permisos'}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={18} color="#0f766e" />
                  </Pressable>
                ) : null}
              </View>
            )}

            {canCaregive || canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Abrir calendarios de visitas y turnos"
                onPress={() =>
                  router.push({
                    pathname: '/shifts',
                    params: { from: 'home', tab: 'visits' },
                  } as Href)
                }
                className="min-h-12 flex-row items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 active:bg-teal-100"
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-teal-100">
                  <CalendarClock size={24} color="#0f766e" />
                </View>
                <View className="flex-1">
                  <Text className="text-lg font-bold text-teal-950">Calendarios</Text>
                  <Text className="mt-0.5 text-sm leading-5 text-teal-800">
                    {canCoordinate
                      ? 'Organiza visitas médicas y turnos del equipo'
                      : 'Consulta las próximas visitas y los turnos'}
                  </Text>
                </View>
                <ChevronRight size={22} color="#0f766e" />
              </Pressable>
            ) : null}

            {canCaregive || canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ficha de emergencia de ${fullName(activeElderly)}`}
                accessibilityHint="Datos para urgencias. Funciona sin conexión."
                onPress={() => router.push('/emergency-card' as Href)}
                className="min-h-12 flex-row items-center gap-3 rounded-2xl bg-red-700 p-4 active:bg-red-800"
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                  <FilePlus size={24} color="#ffffff" />
                </View>
                <View className="flex-1">
                  <Text className="text-lg font-bold text-white">Ficha de emergencia</Text>
                  <Text className="mt-0.5 text-sm leading-5 text-red-100">
                    Datos para urgencias · Funciona sin conexión
                  </Text>
                </View>
                <ChevronRight size={22} color="#ffffff" />
              </Pressable>
            ) : null}

            {todayTasks.error ? (
              <Text
                accessibilityRole="alert"
                className="rounded-xl bg-red-50 p-3 text-base text-red-700"
              >
                {todayTasks.error}
              </Text>
            ) : null}

            {canCaregive ? (
              <>
                <View className="mt-3 gap-3">
                  <Text accessibilityRole="header" className="text-lg font-bold text-slate-900">
                    Acciones Rápidas
                  </Text>

                  <View className="flex-row gap-3">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Registrar constante vital"
                      onPress={() => setIsVitalSignModalOpen(true)}
                      className="flex-1 rounded-2xl border border-teal-200/80 bg-teal-50/90 p-4 active:bg-teal-100/80"
                    >
                      <View className="h-10 w-10 items-center justify-center rounded-xl bg-teal-100/90">
                        <Activity size={22} color="#0f766e" strokeWidth={2.3} />
                      </View>
                      <Text className="mt-3 text-base font-bold text-slate-900">
                        Registrar Constante
                      </Text>
                      <Text className="mt-1 text-xs font-medium text-teal-800">
                        Tensión, pulso, glucosa
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Registrar incidencia"
                      onPress={() => setIsIncidentModalOpen(true)}
                      className="flex-1 rounded-2xl border border-amber-200/80 bg-amber-50/90 p-4 active:bg-amber-100/80"
                    >
                      <View className="h-10 w-10 items-center justify-center rounded-xl bg-amber-100/90">
                        <TriangleAlert size={22} color="#d97706" />
                      </View>
                      <Text className="mt-3 text-base font-bold text-slate-900">
                        Registrar Incidencia
                      </Text>
                      <Text className="mt-1 text-xs font-medium text-amber-800">
                        Caídas, síntomas, avisos
                      </Text>
                    </Pressable>
                  </View>

                  <View className="flex-row gap-3">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Grabar audio de traspaso de turno"
                      onPress={() => setIsTurnoverModalOpen(true)}
                      className="flex-1 rounded-2xl border border-purple-200/80 bg-purple-50/90 p-4 active:bg-purple-100/80"
                    >
                      <View className="h-10 w-10 items-center justify-center rounded-xl bg-purple-100/90">
                        <Mic size={22} color="#7c3aed" />
                      </View>
                      <Text className="mt-3 text-base font-bold text-slate-900">
                        Traspaso de Turno
                      </Text>
                      <Text className="mt-1 text-xs font-medium text-purple-800">
                        Grabar audio de relevo
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Ver medicación. ${nextMedicationSubtitle}`}
                      onPress={() => router.push('/medication')}
                      className="flex-1 rounded-2xl border border-sky-200/80 bg-sky-50/90 p-4 active:bg-sky-100/80"
                    >
                      <View className="h-10 w-10 items-center justify-center rounded-xl bg-sky-100/90">
                        <Pill size={22} color="#0284c7" />
                      </View>
                      <Text className="mt-3 text-base font-bold text-slate-900">
                        Ver Medicación
                      </Text>
                      <Text className="mt-1 text-xs font-medium text-sky-800" numberOfLines={2}>
                        {nextMedicationSubtitle}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View className="mt-4 gap-3">
                  <Text accessibilityRole="header" className="text-lg font-bold text-slate-900">
                    Resumen del turno
                  </Text>

                  <View className={`${ui.card} gap-3.5`}>
                    {summary.latestHandoverAudio ? (
                      <LatestHandoverAudioRow
                        audio={summary.latestHandoverAudio}
                        onOpenDetail={() =>
                          router.push({
                            pathname: '/handover-detail',
                            params: { id: summary.latestHandoverAudio.id },
                          } as Href)
                        }
                        onOfflineError={setToast}
                      />
                    ) : (
                      <View className="flex-row items-center gap-3">
                        <View className="h-11 w-11 items-center justify-center rounded-full bg-slate-100">
                          <Mic size={18} color="#64748b" />
                        </View>
                        <View className="flex-1">
                          <Text className="text-base font-bold text-slate-900">
                            Último audio de relevo
                          </Text>
                          <Text className="mt-0.5 text-sm text-slate-500">
                            Aún no hay audios de relevo registrados.
                          </Text>
                        </View>
                      </View>
                    )}

                    <View className="h-px bg-slate-100" />

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ver próximas tareas programadas"
                      onPress={() => router.push('/activities')}
                      className="gap-2.5 active:opacity-80"
                    >
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-1 flex-row items-center gap-3">
                          <View className="h-11 w-11 items-center justify-center rounded-full bg-teal-50">
                            <Clock3 size={20} color="#0f766e" />
                          </View>
                          <View className="flex-1">
                            <Text className="text-base font-bold text-slate-900">
                              Próximas tareas
                            </Text>
                            <Text
                              accessibilityLabel={`${summary.completed} de ${summary.total} actividades completadas hoy`}
                              className="mt-0.5 text-xs font-semibold text-teal-800"
                            >
                              {summary.completed}/{summary.total} completadas hoy
                            </Text>
                          </View>
                        </View>
                        <View className="flex-row items-center gap-1">
                          <Text className="text-sm font-semibold text-teal-800">Ver tareas</Text>
                          <ArrowRight size={16} color="#0f766e" />
                        </View>
                      </View>

                      <View
                        accessibilityRole="progressbar"
                        accessibilityValue={{ min: 0, max: 100, now: summary.percent }}
                        accessibilityLabel="Actividades completadas hoy"
                        className="h-2 overflow-hidden rounded-full bg-slate-100"
                      >
                        <View
                          className="h-full rounded-full bg-teal-700"
                          style={{ width: `${summary.percent}%` }}
                        />
                      </View>

                      {summary.upcomingTasks.length > 0 ? (
                        <View className="mt-0.5 gap-1.5">
                          {summary.upcomingTasks.map(({ task, title, scheduledTime }) => (
                            <View key={task.id} className="flex-row items-center gap-2">
                              <View className="h-1.5 w-1.5 rounded-full bg-teal-700" />
                              <Text className="min-w-11 text-xs font-bold text-teal-800">
                                {scheduledTime ? formatTime(scheduledTime) : 'Sin hora'}
                              </Text>
                              <Text
                                className="flex-1 text-sm font-medium text-slate-800"
                                numberOfLines={1}
                              >
                                {title}
                              </Text>
                            </View>
                          ))}
                          {summary.remainingPendingTaskCount > 0 ? (
                            <Text className="mt-0.5 text-xs font-semibold text-teal-800">
                              +{summary.remainingPendingTaskCount}{' '}
                              {summary.remainingPendingTaskCount === 1
                                ? 'tarea pendiente'
                                : 'tareas pendientes'}{' '}
                              más
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <Text className="text-sm text-slate-500">
                          {summary.total > 0
                            ? 'No quedan tareas pendientes para hoy.'
                            : 'Hoy no hay actividades programadas.'}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              </>
            ) : (
              <>
                <View className="mt-3 gap-3">
                  <View className="flex-row items-center justify-between gap-3">
                    <Text
                      accessibilityRole="header"
                      className="text-base font-semibold uppercase text-slate-600"
                    >
                      Progreso del día
                    </Text>
                    <Text
                      accessibilityLabel={`${summary.completed} de ${summary.total} actividades completadas`}
                      className="text-lg font-bold text-slate-900"
                    >
                      {summary.completed}/{summary.total}
                    </Text>
                  </View>
                  <View
                    accessibilityRole="progressbar"
                    accessibilityValue={{ min: 0, max: 100, now: summary.percent }}
                    accessibilityLabel="Actividades completadas hoy"
                    className="h-2.5 overflow-hidden rounded-full bg-slate-200"
                  >
                    <View
                      className="h-full rounded-full bg-teal-700"
                      style={{ width: `${summary.percent}%` }}
                    />
                  </View>
                  {summary.total === 0 ? (
                    <Text className="text-base text-slate-500">
                      Hoy no hay actividades programadas.
                    </Text>
                  ) : null}
                </View>

                {summary.pendingDose ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityHint="Abre la medicación de esta persona"
                    className="mt-3 flex-row items-center gap-3 rounded-2xl border border-amber-300 bg-amber-100 p-4 active:bg-amber-200"
                    onPress={() => router.push('/medication')}
                  >
                    <Clock3 size={26} color="#b45309" />
                    <View className="flex-1">
                      <Text className="text-base font-bold text-amber-900">
                        Medicación pendiente
                      </Text>
                      <Text className="mt-1 text-base leading-6 text-amber-800">
                        {summary.pendingDose.medication?.name ?? 'Medicamento no disponible'} ·{' '}
                        {dateToTime(new Date(summary.pendingDose.scheduledTime))} ·{' '}
                        {formatDoseText(
                          summary.pendingDose.prescription.doseAmount,
                          summary.pendingDose.prescription.doseUnit,
                        )}
                      </Text>
                      {summary.pendingDoseCount > 1 ? (
                        <Text className="mt-1 text-sm text-amber-800">
                          {summary.pendingDoseCount} tomas pendientes hoy
                        </Text>
                      ) : null}
                    </View>
                    <ChevronRight size={22} color="#b45309" />
                  </Pressable>
                ) : (
                  <View className="mt-3 flex-row items-center gap-3 rounded-2xl bg-teal-50 p-4">
                    <Check size={22} color={colors.primary} />
                    <Text className="flex-1 text-base font-semibold text-teal-800">
                      No hay tomas pendientes hoy.
                    </Text>
                  </View>
                )}

                {summary.latestHandoverAudio ? (
                  <View className={`${ui.card} mt-3`}>
                    <LatestHandoverAudioRow
                      audio={summary.latestHandoverAudio}
                      onOpenDetail={() =>
                        router.push({
                          pathname: '/handover-detail',
                          params: { id: summary.latestHandoverAudio.id },
                        } as Href)
                      }
                      onOfflineError={setToast}
                    />
                  </View>
                ) : null}

                <View className="mt-3 flex-row flex-wrap items-center justify-between gap-2">
                  <Text
                    accessibilityRole="header"
                    className="text-base font-semibold uppercase text-slate-600"
                  >
                    Próximas tareas
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ver todas las actividades"
                    className="min-h-12 flex-row items-center justify-center gap-1 px-2"
                    onPress={() => router.push('/activities')}
                  >
                    <Text className="text-base font-semibold text-teal-800">Ver todas</Text>
                    <ArrowRight size={18} color="#0f766e" />
                  </Pressable>
                </View>

                {summary.upcomingTasks.length > 0 ? (
                  summary.upcomingTasks.map(({ task, title, scheduledTime }) => (
                    <View key={task.id} className={`${ui.card} flex-row items-center gap-3`}>
                      <View className="h-11 w-11 items-center justify-center rounded-xl bg-teal-50">
                        <Circle size={22} color="#0f766e" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-base font-bold text-slate-900">{title}</Text>
                        <Text className="mt-1 text-base text-slate-500">
                          Pendiente
                          {scheduledTime ? ` · ${formatTime(scheduledTime)}` : ' · Sin hora'}
                        </Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text className="rounded-2xl bg-white p-4 text-base leading-6 text-slate-500">
                    {summary.total > 0
                      ? 'No quedan tareas pendientes para hoy.'
                      : 'Las tareas aparecerán aquí cuando estén programadas.'}
                  </Text>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
