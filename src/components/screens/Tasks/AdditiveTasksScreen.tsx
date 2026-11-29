import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ArrowRight, CalendarClock, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AccordionCard,
  AppText,
  Badge,
  Button,
  Card,
  DatePillSelector,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  ProgressBar,
  SectionHeader,
  SuccessToast,
} from '@/components/ds';
import { ActivityRow } from '@/components/tasks/ActivityRow';
import { RoutineFormSheet } from '@/components/tasks/RoutineFormSheet';
import {
  StandaloneTaskFormSheet,
  type StandaloneTaskDraft,
} from '@/components/tasks/StandaloneTaskFormSheet';
import { TaskActionSheet, type TaskSheetOutcome } from '@/components/tasks/TaskActionSheet';
import { describeRule } from '@/constants/routines';
import type { Routine } from '@/database/models';
import { createStandaloneTask } from '@/database/repositories/dailyTasks';
import {
  createRoutine,
  deleteRoutine,
  updateRoutine,
  type RoutineInput,
} from '@/database/repositories/routines';
import { formatActivityHeaderDate, formatActivityPillLabel } from '@/domain/activities';
import { addDays, todayIso } from '@/domain/recurrence';
import { useActivitiesForDate } from '@/hooks/useActivitiesForDate';
import { useRoutines } from '@/hooks/useRoutines';
import { useTaskResolution } from '@/hooks/useTaskResolution';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { runSyncSafe } from '@/services/syncService';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import { formatTime } from '@/utils/time';

type RoutineSheetState = { routine?: Routine } | null;

type Props = {
  canCoordinate: boolean;
  canCaregive: boolean;
};

function confirmDelete(
  t: TFunction<['activities', 'common', 'errors']>,
  title: string,
  onConfirm: () => void,
) {
  const message = t('routines.deleteMessage', { title });
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(t('routines.deleteTitle'), message, [
    { text: t('common:actions.cancel'), style: 'cancel' },
    { text: t('common:actions.delete'), style: 'destructive', onPress: onConfirm },
  ]);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function AdditiveTasksScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const { t } = useTranslation(['activities', 'common', 'errors']);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const isDualRole = canCoordinate && canCaregive;
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const activities = useActivitiesForDate({
    selectedDate,
    deleteExpiredRoutines: canCoordinate,
  });
  const {
    routines,
    elderlyId: routinesElderlyId,
    isLoading: isLoadingRoutines,
  } = useRoutines(activities.elderlyId);

  const [routineSheet, setRoutineSheet] = useState<RoutineSheetState>(null);
  const [isSavingRoutine, setSavingRoutine] = useState(false);
  const [routineSheetError, setRoutineSheetError] = useState<string | null>(null);

  const [standaloneSheetOpen, setStandaloneSheetOpen] = useState(false);
  const [isSavingStandalone, setSavingStandalone] = useState(false);
  const [standaloneError, setStandaloneError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const handleTaskResolved = useCallback(
    (outcome: TaskSheetOutcome) => {
      setToast(outcome === 'COMPLETED' ? t('toasts.taskCompleted') : t('toasts.taskSkipped'));
    },
    [t],
  );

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

  const { today, relation } = activities;
  const activeElderlyId = activities.elderlyId ?? routinesElderlyId;
  const headerDateLabel = formatActivityHeaderDate(selectedDate);
  const pillLabel = formatActivityPillLabel(selectedDate, today);

  function openRoutineSheet(routine?: Routine) {
    setRoutineSheetError(null);
    setRoutineSheet({ routine });
  }

  function openStandaloneSheet() {
    setStandaloneError(null);
    setStandaloneSheetOpen(true);
  }

  async function submitRoutine(draft: RoutineInput) {
    if (!routineSheet) {
      return;
    }
    setSavingRoutine(true);
    setRoutineSheetError(null);
    try {
      if (routineSheet.routine) {
        await updateRoutine(routineSheet.routine, draft, today);
        setToast(t('toasts.routineUpdated'));
      } else {
        if (!activeElderlyId) {
          throw new Error(t('errors:generic.elderlyUnidentified'));
        }
        await createRoutine(activeElderlyId, draft, today);
        setToast(t('toasts.routineAdded'));
      }
      setRoutineSheet(null);
      void runSyncSafe();
    } catch (submitError) {
      setRoutineSheetError(errorMessage(submitError, t('errors:generic.saveFailedShort')));
    } finally {
      setSavingRoutine(false);
    }
  }

  async function submitStandaloneTask(draft: StandaloneTaskDraft) {
    setSavingStandalone(true);
    setStandaloneError(null);
    try {
      if (!activeElderlyId) {
        throw new Error(t('errors:generic.elderlyUnidentified'));
      }
      await createStandaloneTask(
        activeElderlyId,
        {
          title: draft.title,
          scheduledDate: selectedDate,
          notes: draft.notes,
        },
        today,
      );
      setStandaloneSheetOpen(false);
      setToast(t('toasts.taskAdded'));
      void runSyncSafe();
    } catch (submitError) {
      setStandaloneError(errorMessage(submitError, t('errors.addTaskFailed')));
    } finally {
      setSavingStandalone(false);
    }
  }

  function removeRoutine(routine: Routine) {
    confirmDelete(t, routine.title, () => {
      setActionError(null);
      deleteRoutine(routine, today)
        .then(() => {
          setToast(t('toasts.routineDeleted'));
          void runSyncSafe();
        })
        .catch((deleteError: unknown) =>
          setActionError(errorMessage(deleteError, t('errors.deleteRoutineFailed'))),
        );
    });
  }

  useEffect(() => {
    if (!canCaregive || !taskId || typeof taskId !== 'string') {
      return;
    }
    if (selectedDate !== today) {
      const resetId = setTimeout(() => {
        setSelectedDate(today);
      }, 0);
      return () => clearTimeout(resetId);
    }
    const match = activities.items.find((item) => item.task?.id === taskId);
    if (!match?.task || match.task.status !== 'PENDING') {
      return;
    }
    const targetTask = match.task;
    // Defer setState so it is not synchronous with the effect body
    // (react-hooks/set-state-in-effect + React Compiler).
    const timeoutId = setTimeout(() => {
      openTaskSheet(targetTask, 'COMPLETED');
      router.setParams({ taskId: undefined });
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [activities.items, canCaregive, openTaskSheet, router, selectedDate, taskId, today]);

  const error = actionError ?? activities.error;
  const canCreateRoutine = canCoordinate && !activities.isLoading && activeElderlyId !== null;
  const canAddStandaloneTask =
    (canCaregive || canCoordinate) &&
    relation !== 'past' &&
    !activities.isLoading &&
    activeElderlyId !== null;

  const activeTaskItem = taskSheet
    ? (activities.items.find((item) => item.task?.id === taskSheet.task.id) ?? null)
    : null;

  const visitsShortcutInner = (
    <View className="flex-row items-center gap-3.5" style={{ position: 'relative', zIndex: 1 }}>
      <IconBadge
        tone={isDualRole ? 'neutral' : 'brand'}
        size={36}
        icon={
          <CalendarClock size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        }
      />
      <View className="min-w-0 flex-1">
        <Text className="font-sans-medium text-[15px] leading-[20px] text-ink">
          {t('screen.visitsShortcut.title')}
        </Text>
        <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink-muted">
          {canCoordinate
            ? t('screen.visitsShortcut.coordinatorSubtitle')
            : t('screen.visitsShortcut.caregiverSubtitle')}
        </Text>
      </View>
      <View className="h-7 w-7 items-center justify-center rounded-full bg-surface/85">
        <ArrowRight
          size={iconSizes.sm - 1}
          color={theme.brand.dark}
          strokeWidth={iconStrokes.regular}
        />
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-surface">
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-5"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        {/* 1. Editorial header matching Figma (`actividades CUIDADOR`) */}
        <View className="gap-1.5">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {t('screen.title')}
          </AppText>
          <Text className="font-sans-medium text-[16px] leading-[22px] text-ink-muted">
            {headerDateLabel}
          </Text>
        </View>

        {/* 2. Functional full-width date pill (`< Hoy >`) */}
        <View className="gap-1.5">
          <DatePillSelector
            label={pillLabel}
            dualRole={isDualRole}
            fullWidth
            onPrev={() => setSelectedDate((current) => addDays(current, -1))}
            onNext={() => setSelectedDate((current) => addDays(current, 1))}
            onLabelPress={relation !== 'today' ? () => setSelectedDate(today) : undefined}
            labelAccessibilityLabel={
              relation !== 'today'
                ? t('screen.backToTodayA11y', { label: pillLabel })
                : t('dates.today')
            }
            labelAccessibilityHint={relation !== 'today' ? t('screen.backToTodayHint') : undefined}
          />

          {relation !== 'today' ? (
            <Text className="text-center font-sans text-[12px] leading-[16px] text-ink-muted">
              {relation === 'past' ? t('screen.pastReadOnly') : t('screen.futureReadOnly')}
            </Text>
          ) : null}
        </View>

        {error ? (
          <View
            accessibilityRole="alert"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {error}
            </AppText>
          </View>
        ) : null}

        {!activities.isLoading && !activities.hasElderly ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.card}
            className="p-5"
            style={{ borderWidth: 1.5, borderColor: palette.coordinator.border }}
          >
            <View className="gap-1.5" style={{ position: 'relative', zIndex: 1 }}>
              <AppText variant="subtitle" tone="ink" accessibilityRole="header">
                {t('screen.noElderlyTitle')}
              </AppText>
              <AppText variant="body2" tone="muted">
                {t('screen.noElderlyBody')}
              </AppText>
            </View>
          </DualRoleGradientSurface>
        ) : (
          <>
            {/* 3. Progress bar + clean daily objectives list + inline "+ Añadir tarea" */}
            <View className="gap-6">
              <ProgressBar
                completed={activities.completedCount}
                total={activities.totalCount}
                percent={activities.percent}
                dualRole={isDualRole}
                accessibilityLabel={t('screen.progressA11y', {
                  label: pillLabel.toLocaleLowerCase(getDateBcp47Tag()),
                })}
              />

              {activities.isLoading ? (
                <View className="items-center gap-2.5 py-10">
                  <ActivityIndicator color={theme.brand.primary} />
                  <AppText variant="body2" tone="muted">
                    {t('screen.loadingObjectives')}
                  </AppText>
                </View>
              ) : activities.items.length === 0 ? (
                <Card variant="muted" className="px-4 py-4">
                  <Text className="font-sans text-[14px] leading-[20px] text-ink-muted">
                    {relation === 'today'
                      ? t('screen.emptyToday')
                      : relation === 'past'
                        ? t('screen.emptyPast')
                        : t('screen.emptyFuture')}
                  </Text>
                </Card>
              ) : (
                <View className="gap-5">
                  {activities.items.map((item) => {
                    const interactive =
                      canCaregive && relation === 'today' && !item.isVirtual && item.task !== null;

                    return (
                      <ActivityRow
                        key={item.key}
                        title={item.title}
                        description={item.description}
                        scheduledTime={item.scheduledTime}
                        isCritical={item.isCritical}
                        isStandalone={item.isStandalone}
                        showCoordinatorContext={canCoordinate}
                        recurrenceLabel={
                          canCoordinate && item.routine
                            ? describeRule(item.routine.rule, today)
                            : null
                        }
                        status={item.status}
                        completedAt={item.completedAt}
                        notes={item.notes}
                        interactive={interactive}
                        onPressRow={
                          interactive && item.task
                            ? () => openTaskSheet(item.task!, 'COMPLETED')
                            : undefined
                        }
                        onComplete={
                          interactive && item.task
                            ? () => openTaskSheet(item.task!, 'COMPLETED')
                            : undefined
                        }
                        onSkip={
                          interactive && item.task
                            ? () => openTaskSheet(item.task!, 'SKIPPED')
                            : undefined
                        }
                      />
                    );
                  })}
                </View>
              )}

              {canAddStandaloneTask ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('screen.addTask')}
                  onPress={openStandaloneSheet}
                  className="min-h-[36px] self-start flex-row items-center gap-2 py-1 active:opacity-70"
                >
                  <Plus size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  <Text className="font-sans text-[14px] leading-[20px] text-brand-dark">
                    {t('screen.addTask')}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* 4. Compact DS shortcut to Visits & Shifts */}
            {isDualRole ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('screen.visitsShortcut.a11y')}
                onPress={() =>
                  router.push({
                    pathname: '/shifts',
                    params: { from: 'activities', tab: 'visits' },
                  } as Href)
                }
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              >
                {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
                <DualRoleGradientSurface
                  tone="soft"
                  borderRadius={radii.card}
                  className="px-4 py-3.5"
                >
                  {visitsShortcutInner}
                </DualRoleGradientSurface>
              </Pressable>
            ) : (
              <Card
                variant="muted"
                accessibilityLabel={t('screen.visitsShortcut.a11y')}
                onPress={() =>
                  router.push({
                    pathname: '/shifts',
                    params: { from: 'activities', tab: 'visits' },
                  } as Href)
                }
                className="px-4 py-3.5"
              >
                {visitsShortcutInner}
              </Card>
            )}

            {/* 5. Coordinator routine management (inferred from Salud COORDINADOR 7) */}
            {canCoordinate ? (
              <View className="gap-3.5 pt-1">
                <SectionHeader
                  title={t('routines.sectionTitle')}
                  subtitle={t('routines.sectionSubtitle')}
                  dualRole={isDualRole}
                />

                <Button
                  label={t('routines.new')}
                  variant="brand"
                  size="md"
                  rightIcon={
                    <Plus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  }
                  disabled={!canCreateRoutine}
                  onPress={() => openRoutineSheet()}
                />

                {isLoadingRoutines ? (
                  <View className="items-center gap-2 py-6">
                    <ActivityIndicator color={theme.brand.primary} />
                    <AppText variant="body2" tone="muted">
                      {t('routines.loading')}
                    </AppText>
                  </View>
                ) : routines.length === 0 ? (
                  <Card variant="muted" className="px-4 py-4">
                    <Text className="font-sans text-[14px] leading-[20px] text-ink-muted">
                      {t('routines.empty')}
                    </Text>
                  </Card>
                ) : (
                  <View className="gap-3">
                    {routines.map((routine) => (
                      <AccordionCard
                        key={routine.id}
                        title={routine.title}
                        trailingText={
                          routine.scheduledTime ? formatTime(routine.scheduledTime) : undefined
                        }
                        trailingAction={
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('routines.editA11y', { title: routine.title })}
                            hitSlop={8}
                            onPress={(event) => {
                              event.stopPropagation?.();
                              openRoutineSheet(routine);
                            }}
                            className="h-7 w-7 items-center justify-center rounded-full active:opacity-65"
                          >
                            <Pencil
                              size={16}
                              color={theme.neutral.ink}
                              strokeWidth={iconStrokes.regular}
                            />
                          </Pressable>
                        }
                      >
                        {routine.description ? (
                          <Text className="font-sans text-[14px] leading-[20px] text-ink">
                            {routine.description}
                          </Text>
                        ) : null}

                        <View className="flex-row flex-wrap items-center gap-2">
                          <Badge label={describeRule(routine.rule, today)} tone="brand" />
                          {routine.isCritical ? (
                            <Badge label={t('routines.critical')} tone="warning" />
                          ) : null}
                        </View>

                        <View className="mt-1 flex-row gap-2">
                          <Button
                            label={t('common:actions.edit')}
                            variant="outline"
                            size="sm"
                            leftIcon={
                              <Pencil
                                size={14}
                                color={theme.neutral.ink}
                                strokeWidth={iconStrokes.regular}
                              />
                            }
                            onPress={() => openRoutineSheet(routine)}
                          />
                          <Button
                            label={t('common:actions.delete')}
                            variant="danger"
                            size="sm"
                            leftIcon={
                              <Trash2
                                size={14}
                                color={theme.status.danger}
                                strokeWidth={iconStrokes.regular}
                              />
                            }
                            onPress={() => removeRoutine(routine)}
                          />
                        </View>
                      </AccordionCard>
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {standaloneSheetOpen ? (
        <StandaloneTaskFormSheet
          scheduledDate={selectedDate}
          isSaving={isSavingStandalone}
          errorMessage={standaloneError}
          canSwitchToRoutine={canCreateRoutine}
          onSwitchToRoutine={() => {
            setStandaloneSheetOpen(false);
            openRoutineSheet();
          }}
          onClose={() => {
            if (!isSavingStandalone) {
              setStandaloneSheetOpen(false);
            }
          }}
          onSubmit={(draft) => {
            void submitStandaloneTask(draft);
          }}
        />
      ) : null}

      {canCoordinate && routineSheet ? (
        <RoutineFormSheet
          errorMessage={routineSheetError}
          isSaving={isSavingRoutine}
          onClose={() => setRoutineSheet(null)}
          onSubmit={(draft) => {
            void submitRoutine(draft);
          }}
          routine={routineSheet.routine}
        />
      ) : null}

      {canCaregive && taskSheet ? (
        <TaskActionSheet
          outcome={taskSheet.outcome}
          taskTitle={activeTaskItem?.title ?? taskSheet.task.title ?? undefined}
          initialNote={taskSheet.task.routineId === null ? (taskSheet.task.notes ?? '') : ''}
          allowOutcomeSwitch
          errorMessage={taskSheetError}
          isSaving={isSavingTask}
          onClose={closeTaskSheet}
          onSubmit={(note, outcome) => {
            void submitTaskOutcome(note, outcome);
          }}
        />
      ) : null}
    </View>
  );
}
