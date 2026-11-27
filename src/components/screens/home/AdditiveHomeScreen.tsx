import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import {
  ArrowRight,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Button,
  Card,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  SuccessToast,
} from '@/components/ds';
import IncidentModal from '@/components/screens/logbook/IncidentModal';
import TurnoverRecordModal, {
  type TurnoverSavePayload,
} from '@/components/screens/logbook/TurnoverRecordModal';
import VitalSignModal from '@/components/screens/logbook/VitalSignModal';
import type {
  IncidentSeverityKey,
  IncidentTypeKey,
  VitalSignTypeKey,
} from '@/components/screens/logbook/types';
import { DoseRecordSheet } from '@/components/screens/medication/DoseRecordSheet';
import { TaskActionSheet } from '@/components/tasks/TaskActionSheet';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { Elderly, HandoverAudio, Incident, VitalSign } from '@/database/models';
import { fetchElderlyIds } from '@/database/scope';
import { caregiverHomeSummary } from '@/domain/caregiverHome';
import { parseList } from '@/domain/textList';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCaregiverReminderSync } from '@/hooks/useCaregiverReminderSync';
import { useDoseRecording } from '@/hooks/useDoseRecording';
import { useLatestVitalSigns } from '@/hooks/useLatestVitalSigns';
import { useTaskResolution } from '@/hooks/useTaskResolution';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { drainHandoverAudioUploads } from '@/services/handoverAudioUploadWorker';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import { isoDateToDate } from '@/utils/time';
import { HomeLogbookSection } from './HomeLogbookSection';
import { HomeMedicationSection } from './HomeMedicationSection';
import { HomeTasksSection } from './HomeTasksSection';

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

export default function AdditiveHomeScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const isDualRole = canCoordinate && canCaregive;

  const { activeElderly, activeElderlyId, isLoading: elderlyLoading } = useAvailableElderlies();
  const todayTasks = useTodayTasks({ deleteExpiredRoutines: canCoordinate });
  const { dosesByElderly, isLoading: dosesLoading, madridToday } = useTodayDoses();
  const { items: latestVitals } = useLatestVitalSigns(canCoordinate ? activeElderlyId : null);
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

  const showFeedbackToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  const handleTaskResolved = useCallback((outcome: 'COMPLETED' | 'SKIPPED') => {
    setToast(
      outcome === 'COMPLETED'
        ? 'Tarea registrada como completada.'
        : 'Tarea registrada como omitida.',
    );
  }, []);

  const {
    activeDose,
    isSaving: isSavingDose,
    errorMessage: doseErrorMessage,
    openDoseSheet,
    closeDoseSheet,
    submitDose,
    notifyAlreadyRecorded,
  } = useDoseRecording({
    caregiverId: user?.userId ?? null,
    elderlyId: activeElderlyId,
    madridToday,
    onRecorded: showFeedbackToast,
    onAlreadyRecorded: showFeedbackToast,
  });

  const {
    taskSheet,
    isSavingTask,
    taskSheetError,
    openTaskSheet,
    closeTaskSheet,
    submitTaskOutcome,
  } = useTaskResolution({
    caregiverId: user?.userId ?? null,
    onResolved: handleTaskResolved,
  });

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

  const dateLabel = isoDateToDate(todayTasks.today).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const formattedDate = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
  const greetingTitle = `Hola${user?.firstName ? `, ${user.firstName}` : ''}`;

  const age = activeElderly ? ageInYears(activeElderly.birthDate) : null;
  const allergiesList = parseList(activeElderly?.allergies);
  const bloodTypeLabel = activeElderly?.bloodType?.trim()
    ? `Grupo ${activeElderly.bloodType.trim()}`
    : 'Grupo: no consta';
  const profileMetaItems = [
    'Adulto Sénior',
    age !== null ? `${age} años` : 'Edad no consta',
    bloodTypeLabel,
  ];

  const isLoading = elderlyLoading || todayTasks.isLoading || dosesLoading;

  const profileCardContent = activeElderly ? (
    <View className="gap-3" style={{ position: 'relative', zIndex: 1 }}>
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="flex-1 font-sans-medium text-[20px] leading-[26px] text-brand-dark"
        >
          {fullName(activeElderly)}
        </Text>

        {canCoordinate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar ficha médica de ${fullName(activeElderly)}`}
            onPress={() => setElderlyModalMode('edit')}
            className="flex-row items-center gap-1 rounded-pill bg-surface/80 px-3 py-1 active:opacity-75"
          >
            <Pencil size={12} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-medium text-[12px] text-brand-dark">Editar</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="flex-row flex-wrap items-center gap-x-5 gap-y-1">
        {profileMetaItems.map((item) => (
          <Text key={item} className="font-sans text-[12px] leading-[17px] text-ink">
            {item}
          </Text>
        ))}
      </View>

      {allergiesList.length > 0 ? (
        <View className="flex-row items-start gap-2 rounded-[12px] bg-accent-yellow-soft px-3 py-2">
          <TriangleAlert
            size={14}
            color={theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
            style={{ marginTop: 1 }}
          />
          <Text className="flex-1 font-sans text-[12px] leading-[17px] text-ink">
            <Text className="font-sans-medium">Alergias: </Text>
            {allergiesList.join(', ')}
          </Text>
        </View>
      ) : (
        <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
          Alergias: no consta información.
        </Text>
      )}
    </View>
  ) : null;

  return (
    <View className="flex-1 bg-surface">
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

          {activeDose ? (
            <DoseRecordSheet
              dose={activeDose}
              isSaving={isSavingDose}
              errorMessage={doseErrorMessage}
              onClose={closeDoseSheet}
              onSubmit={submitDose}
            />
          ) : null}

          {taskSheet ? (
            <TaskActionSheet
              outcome={taskSheet.outcome}
              isSaving={isSavingTask}
              errorMessage={taskSheetError}
              onClose={closeTaskSheet}
              onSubmit={(note) => {
                void submitTaskOutcome(note);
              }}
            />
          ) : null}
        </>
      ) : null}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-5"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="gap-1">
          <Text
            accessibilityRole="header"
            className="font-serif-semibold text-[32px] leading-[38px] text-brand-dark"
          >
            {greetingTitle}
          </Text>
          <Text className="font-sans-medium text-[16px] leading-[22px] text-ink-muted">
            {formattedDate}
          </Text>
        </View>

        {isLoading ? (
          <View className="items-center gap-3 py-12">
            <ActivityIndicator color={theme.brand.primary} />
            <AppText variant="body2" tone="muted">
              Cargando información de cuidado…
            </AppText>
          </View>
        ) : !activeElderly || !summary ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.card}
            className="p-5"
            style={{ borderWidth: 1.5, borderColor: palette.coordinator.border }}
          >
            <View className="gap-3.5" style={{ position: 'relative', zIndex: 1 }}>
              <AppText variant="subtitle" tone="ink" accessibilityRole="header">
                {canCoordinate ? 'Aún no hay una persona asociada' : 'No tienes personas asignadas'}
              </AppText>
              <AppText variant="body2" tone="muted">
                Crea un nuevo círculo de cuidado para un familiar mayor o únete a uno existente con
                un código QR o código temporal.
              </AppText>
              <View className="mt-1 flex-row flex-wrap gap-2.5">
                <Button
                  label="Añadir persona"
                  variant="primary"
                  size="md"
                  leftIcon={<Plus size={16} color={theme.brand.onPrimary} strokeWidth={2} />}
                  accessibilityLabel="Añadir persona mayor"
                  onPress={() => setElderlyModalMode('create')}
                  className="flex-1"
                />
                <Button
                  label="Unirme (QR / Código)"
                  variant="outline"
                  size="md"
                  leftIcon={
                    <KeyRound
                      size={16}
                      color={theme.brand.dark}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                  accessibilityLabel="Unirme con código o QR"
                  onPress={() => setJoinCircleOpen(true)}
                  className="flex-1"
                />
              </View>
            </View>
          </DualRoleGradientSurface>
        ) : (
          <>
            {isDualRole ? (
              // TODO(dual-role-gradient): provisional, revisar estilo final
              <DualRoleGradientSurface tone="soft" borderRadius={radii.card} className="p-4">
                {profileCardContent}
              </DualRoleGradientSurface>
            ) : (
              <Card variant="soft" className="p-4">
                {profileCardContent}
              </Card>
            )}

            {canCaregive || canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ficha de emergencia de ${fullName(activeElderly)}`}
                accessibilityHint="Datos para urgencias. Funciona sin conexión."
                onPress={() => router.push('/emergency-card' as Href)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center gap-3 rounded-card border-[1.5px] border-red-200 bg-red-50/75 px-4 py-3.5"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full bg-red-100">
                  <ShieldAlert
                    size={18}
                    color={palette.status.danger}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="font-sans-semibold text-[15px] leading-[20px] text-red-900">
                    Ficha de emergencia
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-red-700">
                    Datos para urgencias · Funciona sin conexión
                  </Text>
                </View>
                <View className="h-7 w-7 items-center justify-center rounded-full bg-red-100">
                  <ArrowRight
                    size={iconSizes.sm - 1}
                    color={palette.status.danger}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
              </Pressable>
            ) : null}

            {todayTasks.error ? (
              <View
                accessibilityRole="alert"
                className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
              >
                <AppText variant="body2" tone="danger">
                  {todayTasks.error}
                </AppText>
              </View>
            ) : null}

            <HomeMedicationSection
              doses={summary.featuredDoses}
              canCoordinate={canCoordinate}
              canCaregive={canCaregive}
              onOpenMedication={() => router.push('/medication')}
              onRecordDose={openDoseSheet}
              onAlreadyRecordedPress={notifyAlreadyRecorded}
            />

            <HomeTasksSection
              tasks={summary.homeTasks}
              completed={summary.completed}
              total={summary.total}
              percent={summary.percent}
              canCoordinate={canCoordinate}
              canCaregive={canCaregive}
              onOpenActivities={() => router.push('/activities')}
              onCompleteTask={(task) => openTaskSheet(task, 'COMPLETED')}
            />

            <HomeLogbookSection
              elderlyFirstName={activeElderly.firstName}
              canCoordinate={canCoordinate}
              canCaregive={canCaregive}
              vitalSigns={latestVitals}
              latestHandoverAudio={summary.latestHandoverAudio}
              onOpenLogbook={() => router.push('/logbook')}
              onOpenMedication={() => router.push('/medication')}
              onOpenVitalSignModal={() => setIsVitalSignModalOpen(true)}
              onOpenIncidentModal={() => setIsIncidentModalOpen(true)}
              onOpenTurnoverModal={() => setIsTurnoverModalOpen(true)}
              onOpenHandoverDetail={(audioId) =>
                router.push({
                  pathname: '/handover-detail',
                  params: { id: audioId },
                } as Href)
              }
              onOfflineAudioError={setToast}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}
