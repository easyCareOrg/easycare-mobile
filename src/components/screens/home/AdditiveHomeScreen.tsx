import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Q } from '@nozbe/watermelondb';
import {
  ArrowRight,
  Clock,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  ShoppingBasket,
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
import VitalSignModal, {
  type CreateCustomVitalActionResult,
} from '@/components/screens/logbook/VitalSignModal';
import type {
  CustomVitalTypeOption,
  IncidentSeverityKey,
  IncidentTypeKey,
  VitalSignTypeKey,
} from '@/components/screens/logbook/types';
import { DoseRecordSheet } from '@/components/screens/medication/DoseRecordSheet';
import { TaskActionSheet } from '@/components/tasks/TaskActionSheet';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { writeLocal } from '@/database/localWrites';
import type { Elderly, HandoverAudio } from '@/database/models';
import {
  createIncidentWithAttachments,
  createVitalSignWithAttachments,
} from '@/database/repositories/logbookAttachments';
import { createCustomVitalType } from '@/database/repositories/customVitalTypes';
import { fetchElderlyIds } from '@/database/scope';
import type { DraftAttachment } from '@/domain/attachments';
import { caregiverHomeSummary } from '@/domain/caregiverHome';
import { computeDurationMs, formatElapsedTimer } from '@/domain/timeEntries';
import { parseList } from '@/domain/textList';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCaregiverReminderSync } from '@/hooks/useCaregiverReminderSync';
import { useCustomVitalTypes } from '@/hooks/useCustomVitalTypes';
import { useDoseRecording } from '@/hooks/useDoseRecording';
import { usePantryItems } from '@/hooks/usePantryItems';
import { useLatestVitalSigns } from '@/hooks/useLatestVitalSigns';
import { useTaskResolution } from '@/hooks/useTaskResolution';
import { useActiveOpenTimeEntry, useLiveClock } from '@/hooks/useTimeEntries';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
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
  const { t } = useTranslation(['home', 'common', 'errors', 'pantry', 'logbook', 'timeEntries']);
  const isDualRole = canCoordinate && canCaregive;

  const { caregiverElderlyIds } = useCurrentElderlyPermissions();
  const {
    elderlies,
    activeElderly,
    activeElderlyId,
    isLoading: elderlyLoading,
  } = useAvailableElderlies();
  const { openEntry: openTimeEntry } = useActiveOpenTimeEntry(user?.userId ?? null);
  const timeClockNow = useLiveClock(Boolean(openTimeEntry));
  const { customVitalTypes } = useCustomVitalTypes(activeElderly?.id ?? null);
  const pantry = usePantryItems(activeElderly?.id ?? null);
  const pantryPendingCount = pantry.items.filter((item) => item.status === 'PENDING').length;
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

  const handleTaskResolved = useCallback(
    (outcome: 'COMPLETED' | 'SKIPPED') => {
      setToast(outcome === 'COMPLETED' ? t('toasts.taskCompleted') : t('toasts.taskSkipped'));
    },
    [t],
  );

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

  const customVitalOptions = useMemo<CustomVitalTypeOption[]>(
    () =>
      customVitalTypes.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
      })),
    [customVitalTypes],
  );

  const handleCreateCustomVitalType = async (input: {
    name: string;
    unit: string;
  }): Promise<CreateCustomVitalActionResult> => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      return { ok: false, message: t('toasts.selectElderlyBeforeSaving') };
    }

    try {
      const result = await createCustomVitalType({
        user,
        elderlyId: targetElderlyId,
        name: input.name,
        unit: input.unit,
      });
      if (!result.ok) {
        return result;
      }
      setToast(t('logbook:toasts.customVitalCreated'));
      return {
        ok: true,
        item: {
          id: result.record.id,
          name: result.record.name,
          unit: result.record.unit,
        },
      };
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to create custom vital type:', err);
      return { ok: false, message: t('logbook:customVitals.errors.saveFailed') };
    }
  };

  const handleSaveVitalSign = async (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
    customVitalTypeId?: string | null;
    customName?: string | null;
    attachments?: DraftAttachment[];
  }) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast(t('toasts.selectElderlyBeforeSaving'));
      return;
    }

    try {
      await createVitalSignWithAttachments({
        user,
        elderlyId: targetElderlyId,
        payload,
      });
      setToast(t('toasts.vitalSaved'));
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save vital sign:', err);
      setToast(t('toasts.vitalSaveFailed'));
    }
  };

  const handleSaveIncident = async (payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
    attachments?: DraftAttachment[];
  }) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast(t('toasts.selectElderlyBeforeSaving'));
      return;
    }

    try {
      await createIncidentWithAttachments({
        user,
        elderlyId: targetElderlyId,
        payload,
      });
      setToast(t('toasts.incidentSaved'));
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save incident:', err);
      setToast(t('toasts.incidentSaveFailed'));
    }
  };

  const handleSaveTurnover = async (payload: TurnoverSavePayload) => {
    const targetElderlyId = activeElderly?.id ?? null;
    if (!user || !targetElderlyId) {
      setToast(t('toasts.selectElderlyBeforeSaving'));
      return;
    }

    try {
      const collection = database.get<HandoverAudio>('handover_audios');
      await writeLocal(async () => {
        if (!(await fetchElderlyIds(user)).includes(targetElderlyId)) {
          throw new Error(t('errors:generic.elderlyUnavailable'));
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
      setToast(t('toasts.handoverSaved'));
    } catch (err) {
      console.error('[AdditiveHomeScreen] Failed to save handover audio:', err);
      setToast(t('toasts.handoverSaveFailed'));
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

  const dateLabel = isoDateToDate(todayTasks.today).toLocaleDateString(getDateBcp47Tag(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const formattedDate = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
  const greetingTitle = user?.firstName
    ? t('greeting.withName', { name: user.firstName })
    : t('greeting.default');

  const age = activeElderly ? ageInYears(activeElderly.birthDate) : null;
  const allergiesList = parseList(activeElderly?.allergies);
  const bloodTypeLabel = activeElderly?.bloodType?.trim()
    ? t('profileCard.bloodType', { bloodType: activeElderly.bloodType.trim() })
    : t('profileCard.bloodTypeUnknown');
  const profileMetaItems = [
    t('profileCard.seniorLabel'),
    age !== null ? t('profileCard.age', { count: age }) : t('profileCard.ageUnknown'),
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
            accessibilityLabel={t('profileCard.editA11y', { name: fullName(activeElderly) })}
            onPress={() => setElderlyModalMode('edit')}
            className="flex-row items-center gap-1 rounded-pill bg-surface/80 px-3 py-1 active:opacity-75"
          >
            <Pencil size={12} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-medium text-[12px] text-brand-dark">
              {t('common:actions.edit')}
            </Text>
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
            <Text className="font-sans-medium">{t('profileCard.allergiesLabel')}</Text>
            {allergiesList.join(', ')}
          </Text>
        </View>
      ) : (
        <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
          {t('profileCard.allergiesUnknown')}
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
              ? t('toasts.circleCreated')
              : t('toasts.medicalRecordUpdated'),
          )
        }
        onClose={() => setElderlyModalMode(null)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(t('toasts.joinedCircle', { name: res.elderlyFirstName }))}
        onClose={() => setJoinCircleOpen(false)}
      />

      {canCaregive ? (
        <>
          <VitalSignModal
            visible={isVitalSignModalOpen}
            customVitalTypes={customVitalOptions}
            onCreateCustomVitalType={handleCreateCustomVitalType}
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
              {t('loadingCare')}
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
                {canCoordinate ? t('empty.titleCoordinator') : t('empty.titleCaregiver')}
              </AppText>
              <AppText variant="body2" tone="muted">
                {t('empty.description')}
              </AppText>
              <View className="mt-1 flex-row flex-wrap gap-2.5">
                <Button
                  label={t('empty.addPerson')}
                  variant="primary"
                  size="md"
                  leftIcon={<Plus size={16} color={theme.brand.onPrimary} strokeWidth={2} />}
                  accessibilityLabel={t('empty.addPersonA11y')}
                  onPress={() => setElderlyModalMode('create')}
                  className="flex-1"
                />
                <Button
                  label={t('empty.join')}
                  variant="outline"
                  size="md"
                  leftIcon={
                    <KeyRound
                      size={16}
                      color={theme.brand.dark}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                  accessibilityLabel={t('empty.joinA11y')}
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
                accessibilityLabel={t('emergency.a11yLabel', { name: fullName(activeElderly) })}
                accessibilityHint={t('emergency.a11yHint')}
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
                    {t('emergency.title')}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-red-700">
                    {t('emergency.subtitle')}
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

            {caregiverElderlyIds.length > 0 || Boolean(openTimeEntry) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  openTimeEntry
                    ? t('timeEntries:clockIn.homeCardShiftTitle', {
                        elderly: (() => {
                          const target = elderlies.find((e) => e.id === openTimeEntry.elderlyId);
                          return target ? fullName(target) : '';
                        })(),
                      })
                    : t('timeEntries:clockIn.homeCardTitle')
                }
                onPress={() => router.push('/clock-in' as Href)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className={`flex-row items-center gap-3 rounded-card border-[1.5px] px-4 py-3.5 ${
                  openTimeEntry
                    ? 'border-amber-300 bg-amber-50/80'
                    : 'border-brand-border bg-brand-soft/60'
                }`}
              >
                <View
                  className={`h-9 w-9 items-center justify-center rounded-full ${
                    openTimeEntry ? 'bg-amber-100' : 'bg-brand-soft'
                  }`}
                >
                  <Clock size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="font-sans-semibold text-[15px] leading-[20px] text-brand-dark"
                  >
                    {openTimeEntry
                      ? t('timeEntries:clockIn.homeCardShiftTitle', {
                          elderly: (() => {
                            const target = elderlies.find((e) => e.id === openTimeEntry.elderlyId);
                            return target ? fullName(target) : '';
                          })(),
                        })
                      : t('timeEntries:clockIn.homeCardTitle')}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
                    {openTimeEntry
                      ? t('timeEntries:clockIn.homeCardShiftMeta', {
                          time: new Date(openTimeEntry.clockInAt).toLocaleTimeString(
                            getDateBcp47Tag(),
                            { hour: '2-digit', minute: '2-digit' },
                          ),
                          elapsed: formatElapsedTimer(
                            computeDurationMs(openTimeEntry.clockInAt, null, timeClockNow),
                          ),
                        })
                      : t('timeEntries:clockIn.homeCardIdle')}
                  </Text>
                </View>
                <View className="h-7 w-7 items-center justify-center rounded-full bg-brand-soft">
                  <ArrowRight
                    size={iconSizes.sm - 1}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
              </Pressable>
            ) : null}

            {canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('timeEntries:careHours.homeCardTitle')}
                onPress={() => router.push('/care-hours' as Href)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center gap-3 rounded-card border-[1.5px] border-brand-border bg-brand-soft/60 px-4 py-3.5"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full bg-brand-soft">
                  <Clock size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="font-sans-semibold text-[15px] leading-[20px] text-brand-dark">
                    {t('timeEntries:careHours.homeCardTitle')}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
                    {t('timeEntries:careHours.homeCardSubtitle')}
                  </Text>
                </View>
                <View className="h-7 w-7 items-center justify-center rounded-full bg-brand-soft">
                  <ArrowRight
                    size={iconSizes.sm - 1}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
              </Pressable>
            ) : null}

            {canCaregive || canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('pantry:homeCardA11y', { name: fullName(activeElderly) })}
                onPress={() => router.push('/pantry' as Href)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center gap-3 rounded-card border-[1.5px] border-brand-border bg-brand-soft/60 px-4 py-3.5"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full bg-brand-soft">
                  <ShoppingBasket
                    size={18}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="font-sans-semibold text-[15px] leading-[20px] text-brand-dark">
                    {t('pantry:homeCard')}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
                    {pantryPendingCount > 0
                      ? t('pantry:homeCardPending', { count: pantryPendingCount })
                      : t('pantry:homeCardEmpty')}
                    {' · '}
                    {t('pantry:homeCardShared')}
                  </Text>
                </View>
                <View className="h-7 w-7 items-center justify-center rounded-full bg-brand-soft">
                  <ArrowRight
                    size={iconSizes.sm - 1}
                    color={theme.brand.dark}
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
