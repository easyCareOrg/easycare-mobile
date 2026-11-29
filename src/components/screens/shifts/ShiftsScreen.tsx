import { useCallback, useMemo, useState } from 'react';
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
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  ArrowLeft,
  ChevronRight,
  CloudUpload,
  Plus,
  ShieldAlert,
  Users,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  DatePillSelector,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  NoticeBanner,
  SectionHeader,
  SegmentedControl,
  SuccessToast,
  type SegmentedControlOption,
} from '@/components/ds';
import { ShiftDetailSheet } from '@/components/shifts/ShiftDetailSheet';
import { ShiftFormSheet } from '@/components/shifts/ShiftFormSheet';
import { ShiftWeekStrip } from '@/components/shifts/ShiftWeekStrip';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { VisitsPanel } from '@/components/visits/VisitsPanel';
import type { CareShift } from '@/database/models';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import {
  createCareShift,
  deleteCareShift,
  updateCareShift,
  type CareShiftInput,
} from '@/database/repositories/careShifts';
import { formatShiftSyncStatus } from '@/domain/careShifts';
import {
  agendaRangeLabel,
  buildShiftAgenda,
  resolveCaregiverFullName,
  shiftWeekNavDate,
  type ShiftAgendaRow,
} from '@/domain/careShiftsPresentation';
import { toIsoDate, todayIso } from '@/domain/recurrence';
import { monthShort } from '@/domain/visits';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships } from '@/hooks/useCareMemberships';
import { useCareShifts } from '@/hooks/useCareShifts';
import { useVisits } from '@/hooks/useVisits';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { isoDateToDate } from '@/utils/time';

type PickerModule = typeof import('@react-native-community/datetimepicker');

function loadNativePicker(): PickerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-community/datetimepicker') as PickerModule;
  } catch {
    return null;
  }
}

const nativePicker = loadNativePicker();

function formatWeekRangePill(startIso: string, endIso: string, today: string): string {
  const [startYear, startMonth, startDay] = startIso.split('-').map(Number);
  const [endYear, endMonth, endDay] = endIso.split('-').map(Number);
  const todayYear = Number(today.slice(0, 4));
  const startMonthLabel = monthShort(startMonth - 1);
  const endMonthLabel = monthShort(endMonth - 1);

  if (startYear === endYear && startMonth === endMonth) {
    const yearSuffix = startYear !== todayYear ? ` ${startYear}` : '';
    return `${startDay} – ${endDay} ${startMonthLabel}${yearSuffix}`;
  }
  if (startYear === endYear) {
    const yearSuffix = startYear !== todayYear ? ` ${startYear}` : '';
    return `${startDay} ${startMonthLabel} – ${endDay} ${endMonthLabel}${yearSuffix}`;
  }
  return `${startDay} ${startMonthLabel} ${startYear} – ${endDay} ${endMonthLabel} ${endYear}`;
}

type Props = {
  canCoordinate: boolean;
  canCaregive?: boolean;
};

type FormSheetState = {
  shift: CareShift | null;
  token: LocalWriteToken;
  contextKey: string;
};

type DetailSheetState = {
  shift: CareShift;
  row: ShiftAgendaRow;
  contextKey: string;
};

type DeleteCopy = { title: string; message: string; cancel: string; confirm: string };

function confirmDelete(copy: DeleteCopy, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(copy.message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(copy.title, copy.message, [
    { text: copy.cancel, style: 'cancel' },
    { text: copy.confirm, style: 'destructive', onPress: onConfirm },
  ]);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

type CalendarTab = 'visits' | 'shifts';

/** `tab` route param; visits is the default calendar. */
function resolveInitialTab(raw: string | string[] | undefined): CalendarTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'shifts' ? 'shifts' : 'visits';
}

/** Tab that opened /shifts; unknown or missing values fall back to Home. */
function resolveShiftsOrigin(raw: string | string[] | undefined): Href {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'activities') {
    return '/activities';
  }
  if (value === 'logbook') {
    return '/logbook';
  }
  return '/';
}

export default function ShiftsScreen({ canCoordinate, canCaregive = false }: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation(['shifts', 'common', 'errors']);
  const language = i18n.language;
  const isDualRole = canCoordinate && canCaregive;
  const tabOptions = useMemo<readonly SegmentedControlOption<CalendarTab>[]>(
    () => [
      {
        key: 'visits',
        label: t('screen.tabs.visits'),
        accessibilityLabel: t('screen.tabs.visits'),
      },
      {
        key: 'shifts',
        label: t('screen.tabs.shifts'),
        accessibilityLabel: t('screen.tabs.shifts'),
      },
    ],
    [t],
  );
  const showDualEmptyIcon = isDualRole || (!canCoordinate && !canCaregive);

  const { from, tab: tabParam } = useLocalSearchParams<{
    from?: string | string[];
    tab?: string | string[];
  }>();
  const [tab, setTab] = useState<CalendarTab>(() => resolveInitialTab(tabParam));
  const [lastTabParam, setLastTabParam] = useState(tabParam);
  // Re-entering the screen from another shortcut selects the requested tab.
  if (lastTabParam !== tabParam) {
    setLastTabParam(tabParam);
    setTab(resolveInitialTab(tabParam));
  }

  const visitsState = useVisits();
  const { user } = useAuth();
  const sync = useSyncStatus();
  const {
    shifts,
    records,
    caregiversById,
    elderlyId,
    userId,
    lastSyncedAt,
    isLoading,
    accessDenied,
  } = useCareShifts();
  const { members, isLoading: membersLoading } = useCareMemberships(elderlyId);
  const { elderlies } = useAvailableElderlies();

  const today = todayIso();
  const contextKey = userId && elderlyId ? `${userId}|${elderlyId}` : null;
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [formSheet, setFormSheet] = useState<FormSheetState | null>(null);
  const [detailSheet, setDetailSheet] = useState<DetailSheetState | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [boundContextKey, setBoundContextKey] = useState(contextKey);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  // Close any open form/detail when the care context changes (render-time adjust).
  if (boundContextKey !== contextKey) {
    setBoundContextKey(contextKey);
    setFormSheet(null);
    setDetailSheet(null);
    setSheetError(null);
    setActionError(null);
    setSaving(false);
    setDatePickerOpen(false);
  }

  // Drop detail/form if the underlying shift disappeared.
  if (detailSheet && !shifts.some((item) => item.id === detailSheet.shift.id)) {
    setDetailSheet(null);
  }
  if (formSheet?.shift && !shifts.some((item) => item.id === formSheet.shift!.id)) {
    setFormSheet(null);
  }

  const membersById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(member.userId, member.fullName);
    }
    return map;
  }, [members]);

  const lookup = useMemo(() => ({ caregiversById, membersById }), [caregiversById, membersById]);

  const agenda = useMemo(
    () => buildShiftAgenda({ records, anchorDate: selectedDate, lookup }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- agenda copy follows the language
    [lookup, records, selectedDate, language],
  );

  const range = useMemo(() => agendaRangeLabel(selectedDate), [selectedDate]);
  const currentWeekRange = useMemo(() => agendaRangeLabel(today), [today]);
  const isCurrentWeek = range.start === currentWeekRange.start;
  const weekPillLabel = useMemo(
    () => formatWeekRangePill(range.start, range.end, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- month labels follow the language
    [range.end, range.start, today, language],
  );

  // Authorized elderly only — never fall back to another circle when active is invalid.
  const activeElderly = useMemo(
    () => (elderlyId ? (elderlies.find((item) => item.id === elderlyId) ?? null) : null),
    [elderlies, elderlyId],
  );
  const elderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;

  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const syncStatus = formatShiftSyncStatus({ offline, lastSyncedAt });
  const showNotDownloadedEmpty =
    !syncStatus.hasDownloaded && shifts.length === 0 && !accessDenied && elderlyId !== null;
  const pendingCount = sync.pendingCount ?? 0;

  function handleOpenWeekDatePicker() {
    if (Platform.OS === 'android' && nativePicker) {
      nativePicker.DateTimePickerAndroid.open({
        value: isoDateToDate(selectedDate),
        mode: 'date',
        onChange: (event: DateTimePickerEvent, date?: Date) => {
          if (event.type === 'set' && date) {
            setSelectedDate(toIsoDate(date));
          }
        },
      });
      return;
    }
    setDatePickerOpen((open) => !open);
  }

  function openDetail(row: ShiftAgendaRow) {
    if (!userId || !elderlyId) {
      return;
    }
    const shift = shifts.find((item) => item.id === row.shiftId);
    if (!shift) {
      return;
    }
    setSheetError(null);
    setDetailSheet({
      shift,
      row,
      contextKey: `${userId}|${elderlyId}`,
    });
  }

  function openForm(shift: CareShift | null) {
    if (!userId || !elderlyId) {
      return;
    }
    setDetailSheet(null);
    setSheetError(null);
    setFormSheet({
      shift,
      token: captureLocalWriteToken(userId, elderlyId),
      contextKey: `${userId}|${elderlyId}`,
    });
  }

  async function submit(draft: CareShiftInput) {
    if (!user || !elderlyId || !userId || !formSheet || formSheet.contextKey !== contextKey) {
      setSheetError(t('errors:localWrite.careContextChanged'));
      setFormSheet(null);
      return;
    }
    setSaving(true);
    setSheetError(null);
    try {
      const isEditing = Boolean(formSheet.shift);
      if (formSheet.shift) {
        await updateCareShift(user, formSheet.shift, draft, formSheet.token);
      } else {
        await createCareShift(user, elderlyId, draft, formSheet.token);
      }
      setFormSheet(null);
      setToast(
        offline ? t('toast.savedOffline') : isEditing ? t('toast.updated') : t('toast.saved'),
      );
      void runSyncSafe();
    } catch (error) {
      setSheetError(errorMessage(error, t('errors.saveFailed')));
    } finally {
      setSaving(false);
    }
  }

  async function remove(shift: CareShift, token: LocalWriteToken, openedKey: string) {
    if (!user || !userId || !elderlyId || openedKey !== contextKey) {
      setActionError(t('errors:localWrite.careContextChanged'));
      setFormSheet(null);
      return;
    }
    setActionError(null);
    try {
      await deleteCareShift(user, shift, token);
      setFormSheet(null);
      setToast(
        shift.rule.assignmentType === 'WEEKLY' ? t('toast.seriesDeleted') : t('toast.deleted'),
      );
      void runSyncSafe();
    } catch (error) {
      setActionError(errorMessage(error, t('errors.deleteFailed')));
    }
  }

  function goBack() {
    router.replace(resolveShiftsOrigin(from));
  }

  const shiftsSubtitle = isDualRole
    ? t('screen.subtitle.dual')
    : canCoordinate
      ? t('screen.subtitle.coordinator')
      : t('screen.subtitle.caregiver');

  const canRenderWeekStrip =
    !isLoading && !accessDenied && elderlyId !== null && !showNotDownloadedEmpty;

  const accessDeniedCard = (
    <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
      {showDualEmptyIcon ? (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface
          tone="soft"
          borderRadius={radii.full}
          className="items-center justify-center"
          style={{ width: 52, height: 52 }}
        >
          <View style={{ position: 'relative', zIndex: 1 }}>
            <ShieldAlert
              size={iconSizes.md}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          </View>
        </DualRoleGradientSurface>
      ) : (
        <IconBadge
          size={52}
          tone="warning"
          icon={
            <ShieldAlert
              size={iconSizes.md}
              color={theme.neutral.ink}
              strokeWidth={iconStrokes.regular}
            />
          }
        />
      )}
      <AppText
        variant="subtitle"
        tone="brandDark"
        accessibilityRole="header"
        className="text-center"
      >
        {t('screen.accessDenied.title')}
      </AppText>
      <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
        {t('screen.accessDenied.body')}
      </Text>
    </Card>
  );

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        {/* Cabecera editorial igual que Ficha de emergencia e Informes semanales */}
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.back')}
            hitSlop={8}
            onPress={goBack}
            className="flex-row items-center gap-1.5 self-start rounded-pill py-1 pr-3 active:opacity-70"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] leading-[18px] text-brand-dark">
              {t('common:actions.back')}
            </Text>
          </Pressable>

          <View className="gap-1">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('screen.title')}
            </AppText>
            <Text className="font-sans-medium text-[13px] leading-[18px] text-ink-muted">
              {elderlyName
                ? t('screen.agendaOf', { name: elderlyName })
                : t('screen.selectElderly')}
            </Text>
          </View>
        </View>

        {/* Avisos contextuales de sincronización (solo si offline o hay pendientes) */}
        {syncStatus.offlineNotice ? (
          <View accessibilityLiveRegion="polite">
            <NoticeBanner
              message={syncStatus.offlineNotice}
              icon={
                <WifiOff
                  size={iconSizes.sm}
                  color={theme.neutral.ink}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
          </View>
        ) : null}

        {pendingCount > 0 ? (
          <View
            accessibilityLiveRegion="polite"
            className="flex-row items-center justify-between gap-2.5 rounded-[14px] bg-accent-yellow-soft px-3 py-2"
          >
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
              <CloudUpload
                size={iconSizes.sm}
                color={theme.neutral.ink}
                strokeWidth={iconStrokes.regular}
              />
              <Text className="flex-1 font-sans text-[12px] leading-[17px] text-ink">
                {t('screen.pendingChanges', { count: pendingCount })}
              </Text>
            </View>
            <Button
              label={
                sync.status === 'syncing'
                  ? t('common:sync.details.syncingButton')
                  : t('common:actions.retry')
              }
              accessibilityLabel={t('screen.retrySync')}
              variant="ghost"
              size="sm"
              disabled={sync.status === 'syncing'}
              onPress={() => void sync.retry()}
              className="min-h-[30px] shrink-0 px-2 py-1"
            />
          </View>
        ) : null}

        {/* Selector de pestaña Visitas / Turnos */}
        <SegmentedControl
          options={tabOptions}
          value={tab}
          onChange={setTab}
          dualRole={isDualRole}
        />

        {tab === 'visits' ? (
          accessDenied ? (
            accessDeniedCard
          ) : (
            <VisitsPanel
              canCoordinate={canCoordinate}
              canCaregive={canCaregive}
              offline={offline}
              state={visitsState}
              members={members}
              membersLoading={membersLoading}
              onSaved={setToast}
            />
          )
        ) : (
          <View className="gap-4">
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <SectionHeader
                title={t('screen.rosterTitle')}
                subtitle={shiftsSubtitle}
                className="min-w-[180px] flex-1"
              />
              {canCoordinate ? (
                <Button
                  label={t('screen.newShift')}
                  accessibilityLabel={t('screen.newShift')}
                  variant="brand"
                  size="sm"
                  leftIcon={
                    <Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  }
                  disabled={!elderlyId || isLoading || accessDenied}
                  onPress={() => openForm(null)}
                />
              ) : null}
            </View>

            {/* Navegador semanal con DatePillSelector + acceso rápido a fecha y semana actual */}
            <View className="gap-2">
              <DatePillSelector
                label={weekPillLabel}
                fullWidth
                dualRole={isDualRole}
                prevAccessibilityLabel={t('screen.week.previous')}
                nextAccessibilityLabel={t('screen.week.next')}
                onPrev={() => setSelectedDate((current) => shiftWeekNavDate(current, -1))}
                onNext={() => setSelectedDate((current) => shiftWeekNavDate(current, 1))}
                onLabelPress={handleOpenWeekDatePicker}
                labelAccessibilityLabel={t('screen.week.labelA11y', { range: weekPillLabel })}
                labelAccessibilityHint={t('screen.week.labelHint')}
              />

              {!isCurrentWeek ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('screen.week.backToCurrent')}
                  hitSlop={6}
                  onPress={() => {
                    setSelectedDate(today);
                    setDatePickerOpen(false);
                  }}
                  className="self-center rounded-pill px-3 py-1 active:opacity-70"
                >
                  <Text className="font-sans-medium text-[12px] leading-[16px] text-brand-dark">
                    {t('screen.week.backToCurrent')}
                  </Text>
                </Pressable>
              ) : null}

              {datePickerOpen ? (
                <Card variant="outlined" className="gap-2.5 rounded-card p-3.5">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="font-sans-medium text-[13px] text-ink">
                      {t('screen.week.pickDate')}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('screen.week.closePicker')}
                      hitSlop={8}
                      onPress={() => setDatePickerOpen(false)}
                      className="h-7 w-7 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                    >
                      <X size={14} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                    </Pressable>
                  </View>
                  <DatePickerField
                    key={selectedDate}
                    value={selectedDate}
                    onChange={(nextDate) => {
                      setSelectedDate(nextDate);
                      setDatePickerOpen(false);
                    }}
                  />
                </Card>
              ) : null}
            </View>

            {/* Tira visual semanal de 7 días (L–D) */}
            {canRenderWeekStrip ? (
              <ShiftWeekStrip
                anchorDate={selectedDate}
                selectedDate={selectedDate}
                today={today}
                records={records}
                currentUserId={user?.userId ?? null}
                canCoordinate={canCoordinate}
                canCaregive={canCaregive}
                onSelectDate={(nextDate) => {
                  setSelectedDate(nextDate);
                  setDatePickerOpen(false);
                }}
              />
            ) : null}

            {actionError ? (
              <View
                accessibilityRole="alert"
                className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
              >
                <AppText variant="body2" tone="danger">
                  {actionError}
                </AppText>
              </View>
            ) : null}

            {isLoading ? (
              <View className="items-center gap-2.5 py-10">
                <ActivityIndicator color={theme.brand.primary} />
                <Text className="font-sans text-[13px] text-ink-muted">
                  {t('screen.loadingShifts')}
                </Text>
              </View>
            ) : accessDenied ? (
              accessDeniedCard
            ) : elderlyId === null ? (
              <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
                {showDualEmptyIcon ? (
                  // TODO(dual-role-gradient): provisional, revisar estilo final
                  <DualRoleGradientSurface
                    tone="soft"
                    borderRadius={radii.full}
                    className="items-center justify-center"
                    style={{ width: 52, height: 52 }}
                  >
                    <View style={{ position: 'relative', zIndex: 1 }}>
                      <Users
                        size={iconSizes.md}
                        color={theme.brand.dark}
                        strokeWidth={iconStrokes.regular}
                      />
                    </View>
                  </DualRoleGradientSurface>
                ) : (
                  <IconBadge
                    size={52}
                    tone="brand"
                    icon={
                      <Users
                        size={iconSizes.md}
                        color={theme.brand.dark}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                  />
                )}
                <AppText
                  variant="subtitle"
                  tone="brandDark"
                  accessibilityRole="header"
                  className="text-center"
                >
                  {t('screen.noElderly.title')}
                </AppText>
                <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                  {t('screen.noElderly.body')}
                </Text>
              </Card>
            ) : showNotDownloadedEmpty ? (
              <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
                <IconBadge
                  size={52}
                  tone="warning"
                  icon={
                    <WifiOff
                      size={iconSizes.md}
                      color={theme.neutral.ink}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                />
                <AppText
                  variant="subtitle"
                  tone="brandDark"
                  accessibilityRole="header"
                  className="text-center"
                >
                  {t('screen.notDownloadedTitle')}
                </AppText>
                <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                  {syncStatus.notDownloadedMessage}
                </Text>
              </Card>
            ) : agenda.length === 0 ? (
              <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
                <IconBadge
                  size={52}
                  tone="brand"
                  icon={
                    <Users
                      size={iconSizes.md}
                      color={theme.brand.dark}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                />
                <AppText
                  variant="subtitle"
                  tone="brandDark"
                  accessibilityRole="header"
                  className="text-center"
                >
                  {t('screen.emptyWeek.title')}
                </AppText>
                <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                  {t('screen.emptyWeek.body')}
                </Text>
                {canCoordinate ? (
                  <Button
                    label={t('screen.newShift')}
                    variant="brand"
                    size="sm"
                    leftIcon={
                      <Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                    }
                    className="mt-1 self-center"
                    onPress={() => openForm(null)}
                  />
                ) : null}
              </Card>
            ) : (
              <View className="gap-4">
                {agenda.map((group) => {
                  const isTodayGroup = group.date === today;
                  const isSelectedGroup = group.date === selectedDate;
                  return (
                    <View key={group.date} className="gap-2">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text
                          accessibilityRole="header"
                          className="font-serif-medium text-[16px] leading-[22px] text-brand-dark"
                        >
                          {group.title}
                        </Text>
                        {isTodayGroup ? (
                          <Badge
                            label={t('screen.today')}
                            tone="brand"
                            className="px-2.5 py-0.5"
                            textClassName="text-[11px] leading-[15px]"
                          />
                        ) : isSelectedGroup ? (
                          <Badge
                            label={t('screen.selectedDay')}
                            tone="neutral"
                            className="px-2.5 py-0.5"
                            textClassName="text-[11px] leading-[15px]"
                          />
                        ) : null}
                      </View>

                      <Card variant="outlined" className="overflow-hidden rounded-card p-0">
                        {group.rows.map((row, index) => {
                          const own = Boolean(user && row.caregiverId === user.userId);
                          const name = resolveCaregiverFullName(row.caregiverId, lookup);
                          // En rol combinado, los turnos propios usan el tinte morado de Cuidador (opción A).
                          const useDualCaregiverTint = own && isDualRole;
                          const rowBgClass = useDualCaregiverTint
                            ? 'bg-caregiver-soft active:opacity-90'
                            : own
                              ? 'bg-brand-soft active:opacity-90'
                              : 'bg-surface active:bg-card-gray/50';
                          const timeColorClass = useDualCaregiverTint
                            ? 'text-caregiver-dark'
                            : own || canCoordinate
                              ? 'text-brand-dark'
                              : 'text-ink';

                          return (
                            <Pressable
                              key={row.key}
                              accessibilityRole="button"
                              accessibilityLabel={t('screen.rowA11y', { name })}
                              onPress={() => openDetail(row)}
                              className={`flex-row items-center gap-3 px-4 py-3.5 ${
                                index > 0 ? 'border-t border-brand-border/35' : ''
                              } ${rowBgClass}`}
                            >
                              <View className="min-w-[56px] shrink-0 items-start gap-0.5">
                                <Text
                                  className={`font-sans-semibold text-[13px] leading-[17px] ${timeColorClass}`}
                                  style={{ fontVariant: ['tabular-nums'] }}
                                >
                                  {row.startLabel}
                                </Text>
                                <Text
                                  className={`font-sans-semibold text-[13px] leading-[17px] ${timeColorClass}`}
                                  style={{ fontVariant: ['tabular-nums'] }}
                                >
                                  {row.endLabel}
                                </Text>
                                {row.timeHint ? (
                                  <Text className="mt-0.5 font-sans-medium text-[10px] leading-[13px] text-ink-muted">
                                    {row.timeHint}
                                  </Text>
                                ) : null}
                              </View>

                              <View className="min-w-0 flex-1 gap-1">
                                <View className="flex-row flex-wrap items-center gap-2">
                                  <Text
                                    className="shrink font-sans-semibold text-[15px] leading-[20px] text-ink"
                                    numberOfLines={1}
                                  >
                                    {name}
                                  </Text>
                                  {own ? (
                                    useDualCaregiverTint ? (
                                      <View className="self-start rounded-pill bg-caregiver-border/60 px-2.5 py-0.5">
                                        <Text className="font-sans-semibold text-[11px] leading-[15px] text-caregiver-dark">
                                          {t('screen.ownShift')}
                                        </Text>
                                      </View>
                                    ) : (
                                      <Badge
                                        label={t('screen.ownShift')}
                                        tone="brand"
                                        className="px-2.5 py-0.5"
                                        textClassName="text-[11px] leading-[15px] font-sans-semibold"
                                      />
                                    )
                                  ) : null}
                                </View>
                                <Text
                                  className="font-sans text-[12px] leading-[17px] text-ink-muted"
                                  numberOfLines={2}
                                >
                                  {row.handoverLine}
                                </Text>
                              </View>

                              <ChevronRight
                                size={18}
                                color={theme.neutral.muted}
                                strokeWidth={iconStrokes.regular}
                              />
                            </Pressable>
                          );
                        })}
                      </Card>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {tab === 'shifts' && detailSheet && detailSheet.contextKey === contextKey ? (
        <ShiftDetailSheet
          key={`detail|${detailSheet.contextKey}|${detailSheet.shift.id}|${detailSheet.row.occurrenceStartDate}`}
          shift={detailSheet.shift}
          occurrence={{
            occurrenceStartDate: detailSheet.row.occurrenceStartDate,
            absoluteStartDate: detailSheet.row.absoluteStartDate,
            absoluteStartTime: detailSheet.row.absoluteStartTime,
            absoluteEndDate: detailSheet.row.absoluteEndDate,
            absoluteEndTime: detailSheet.row.absoluteEndTime,
          }}
          lookup={lookup}
          canCoordinate={canCoordinate}
          onClose={() => setDetailSheet(null)}
          onEdit={() => openForm(detailSheet.shift)}
        />
      ) : null}

      {tab === 'shifts' && canCoordinate && formSheet && formSheet.contextKey === contextKey ? (
        <ShiftFormSheet
          key={`${formSheet.contextKey}|${formSheet.shift?.id ?? 'new'}`}
          caregivers={members}
          defaultStartDate={selectedDate}
          errorMessage={sheetError}
          existing={records}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) {
              setFormSheet(null);
            }
          }}
          onDelete={
            formSheet.shift
              ? () => {
                  const opened = formSheet;
                  const isWeekly = opened.shift?.rule.assignmentType === 'WEEKLY';
                  const copy = {
                    title: isWeekly ? t('delete.seriesTitle') : t('delete.title'),
                    message: isWeekly ? t('delete.seriesMessage') : t('delete.message'),
                    cancel: t('common:actions.cancel'),
                    confirm: t('common:actions.delete'),
                  };
                  confirmDelete(copy, () => {
                    if (!opened.shift) {
                      return;
                    }
                    void remove(opened.shift, opened.token, opened.contextKey);
                  });
                }
              : undefined
          }
          onSubmit={(draft) => {
            void submit(draft);
          }}
          shift={formSheet.shift}
        />
      ) : null}

      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />
    </View>
  );
}
