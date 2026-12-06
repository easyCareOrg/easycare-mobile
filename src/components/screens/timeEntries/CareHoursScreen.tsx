import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ChevronDown, Clock, Info, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  NoticeBanner,
} from '@/components/ds';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import {
  computeDurationMs,
  crossesLocalMidnight,
  filterCareHours,
  formatDurationCompact,
  getIsoWeekRangeLocal,
  getMonthRangeLocal,
  toLocalIsoDate,
  type TimeEntryView,
} from '@/domain/timeEntries';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCircleTimeEntries } from '@/hooks/useTimeEntries';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { isoDateToDate } from '@/utils/time';

type PeriodPreset = 'thisMonth' | 'thisWeek' | 'all' | 'custom';

function formatClockTime(epochMs: number, localeTag: string): string {
  return new Date(epochMs).toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDay(epochMs: number, localeTag: string): string {
  const raw = isoDateToDate(toLocalIsoDate(epochMs)).toLocaleDateString(localeTag, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const cleaned = raw.replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function CareHoursScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 680;
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('timeEntries');
  const localeTag = getDateBcp47Tag(i18n.language);

  const { user } = useAuth();
  const {
    activeElderlyId,
    canCoordinate,
    isLoading: permsLoading,
  } = useCurrentElderlyPermissions();
  const { activeElderly, isLoading: elderlyLoading } = useAvailableElderlies();
  const syncStatus = useSyncStatus();

  const {
    entries,
    caregivers,
    caregiverNameById,
    lastSyncedAt,
    isLoading: entriesLoading,
  } = useCircleTimeEntries(activeElderlyId, user?.userId ?? null, canCoordinate);

  const [selectedCaregiverId, setSelectedCaregiverId] = useState<string>('ALL');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('thisMonth');
  const [customFromDate, setCustomFromDate] = useState<string | null>(null);
  const [customToDate, setCustomToDate] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState<'caregiver' | 'period' | null>(null);
  const [reasonEntry, setReasonEntry] = useState<TimeEntryView | null>(null);

  const caregiverOptions = useMemo(
    () => [
      { value: 'ALL', label: t('careHours.allCaregivers') },
      ...caregivers.map((item) => ({
        value: item.id,
        label: item.fullName,
      })),
    ],
    [caregivers, t],
  );

  const periodOptions = useMemo<{ value: PeriodPreset; label: string }[]>(
    () => [
      { value: 'thisMonth', label: t('careHours.presets.thisMonth') },
      { value: 'thisWeek', label: t('careHours.presets.thisWeek') },
      { value: 'all', label: t('careHours.presets.all') },
      { value: 'custom', label: t('careHours.presets.custom') },
    ],
    [t],
  );

  const effectiveRange = useMemo(() => {
    const now = new Date();
    if (periodPreset === 'thisMonth') {
      const range = getMonthRangeLocal(now);
      return { fromDate: range.startDate, toDate: range.endDate };
    }
    if (periodPreset === 'thisWeek') {
      const range = getIsoWeekRangeLocal(now);
      return { fromDate: range.startDate, toDate: range.endDate };
    }
    if (periodPreset === 'custom') {
      return { fromDate: customFromDate, toDate: customToDate };
    }
    return { fromDate: null, toDate: null };
  }, [periodPreset, customFromDate, customToDate]);

  const filtered = useMemo(
    () =>
      filterCareHours(entries, {
        caregiverId: selectedCaregiverId,
        fromDate: effectiveRange.fromDate,
        toDate: effectiveRange.toDate,
      }),
    [entries, selectedCaregiverId, effectiveRange.fromDate, effectiveRange.toDate],
  );

  const selectedCaregiverLabel =
    caregiverOptions.find((opt) => opt.value === selectedCaregiverId)?.label ??
    t('careHours.allCaregivers');
  const selectedPeriodLabel =
    periodOptions.find((opt) => opt.value === periodPreset)?.label ??
    t('careHours.presets.thisMonth');

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  }

  const elderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : '';
  const isLoading = permsLoading || elderlyLoading || (canCoordinate && entriesLoading);
  const isOffline = syncStatus.connection === 'offline' || syncStatus.connection === 'unavailable';

  const lastSyncedLabel = lastSyncedAt
    ? t('careHours.lastSynced', {
        time: new Date(lastSyncedAt).toLocaleString(localeTag, {
          dateStyle: 'short',
          timeStyle: 'short',
        }),
      })
    : t('careHours.neverSynced');

  function renderStatusCell(entry: TimeEntryView, showEmptyDash: boolean) {
    if (entry.status === 'OPEN') {
      return <Badge label={t('badges.inProgress')} tone="brand" />;
    }
    if (entry.status === 'CORRECTED') {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('actions.viewReason')}
          onPress={() => setReasonEntry(entry)}
          className="flex-row items-center gap-1 self-start active:opacity-75"
        >
          <Badge label={t('badges.corrected')} tone="warning" />
          <Info size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        </Pressable>
      );
    }
    if (entry.isPendingSync) {
      return <Badge label={t('badges.pendingSync')} tone="neutral" />;
    }
    if (showEmptyDash) {
      return <Text className="font-sans text-[13px] text-ink-muted">—</Text>;
    }
    return null;
  }

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-4xl self-center gap-4 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="flex-row items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('actions.backA11y')}
            onPress={handleBack}
            style={{ minHeight: 44, minWidth: 44 }}
            className="flex-row items-center gap-1.5 self-start rounded-pill px-2 py-1.5 active:bg-card-gray"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] text-brand-dark">
              {t('actions.back')}
            </Text>
          </Pressable>
        </View>

        <View className="gap-1">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {t('careHours.title')}
          </AppText>
          {elderlyName ? (
            <AppText variant="body2" tone="muted">
              {t('careHours.subtitle', { name: elderlyName })}
            </AppText>
          ) : null}
          <Text className="font-sans text-[12px] text-ink-muted">{lastSyncedLabel}</Text>
        </View>

        {isLoading ? (
          <View className="items-center gap-3 py-12">
            <ActivityIndicator color={theme.brand.primary} />
          </View>
        ) : !canCoordinate ? (
          <Card variant="muted" className="gap-2 p-5">
            <AppText variant="subtitle" tone="ink" accessibilityRole="header">
              {t('careHours.noCoordinatorAccessTitle')}
            </AppText>
            <AppText variant="body2" tone="muted">
              {t('careHours.noCoordinatorAccessBody')}
            </AppText>
          </Card>
        ) : (
          <>
            {isOffline ? (
              <NoticeBanner
                message={t('careHours.offlineNotice')}
                icon={
                  <WifiOff
                    size={iconSizes.sm}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
            ) : null}

            <View className="flex-row flex-wrap gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('careHours.caregiverFilterChip', {
                  value: selectedCaregiverLabel,
                })}
                onPress={() => setPickerOpen('caregiver')}
                className="min-h-[42px] flex-row items-center gap-1.5 rounded-compact border border-brand-border bg-brand-soft/45 px-3.5 py-2 active:opacity-80"
              >
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('careHours.caregiverFilterChip', { value: selectedCaregiverLabel })}
                </Text>
                <ChevronDown size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('careHours.periodFilterChip', {
                  value: selectedPeriodLabel,
                })}
                onPress={() => setPickerOpen('period')}
                className="min-h-[42px] flex-row items-center gap-1.5 rounded-compact border border-brand-border bg-brand-soft/45 px-3.5 py-2 active:opacity-80"
              >
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('careHours.periodFilterChip', { value: selectedPeriodLabel })}
                </Text>
                <ChevronDown size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              </Pressable>
            </View>

            {periodPreset === 'custom' ? (
              <Card variant="outlined" className="flex-row gap-3 p-3.5">
                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[12px] text-ink">
                    {t('careHours.fromDate')}
                  </Text>
                  <DatePickerField
                    value={customFromDate}
                    placeholder={t('careHours.datePlaceholder')}
                    onChange={setCustomFromDate}
                    onClear={() => setCustomFromDate(null)}
                  />
                </View>
                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[12px] text-ink">
                    {t('careHours.toDate')}
                  </Text>
                  <DatePickerField
                    value={customToDate}
                    placeholder={t('careHours.datePlaceholder')}
                    minimumDate={customFromDate ?? undefined}
                    onChange={setCustomToDate}
                    onClear={() => setCustomToDate(null)}
                  />
                </View>
              </Card>
            ) : null}

            {filtered.openCount > 0 ? (
              <NoticeBanner
                message={t('careHours.openIncludedNote', { count: filtered.openCount })}
              />
            ) : null}

            {filtered.rows.length === 0 ? (
              <Card variant="muted" className="items-center gap-2 p-6">
                <Clock size={26} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                <AppText variant="subtitle" tone="ink" className="text-center">
                  {t('careHours.emptyTitle')}
                </AppText>
                <AppText variant="body2" tone="muted" className="text-center">
                  {t('careHours.emptyBody')}
                </AppText>
              </Card>
            ) : isWide ? (
              <Card variant="outlined" className="overflow-hidden p-0">
                <View className="flex-row items-center border-b border-brand-border bg-brand-soft/60 px-4 py-3">
                  <Text className="flex-[1.5] font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.caregiver')}
                  </Text>
                  <Text className="flex-[1.1] font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.day')}
                  </Text>
                  <Text className="flex-[0.8] font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.in')}
                  </Text>
                  <Text className="flex-1 font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.out')}
                  </Text>
                  <Text className="flex-1 font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.duration')}
                  </Text>
                  <Text className="flex-[1.1] font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.status')}
                  </Text>
                </View>

                {filtered.rows.map((entry, idx) => {
                  const caregiverName =
                    caregiverNameById.get(entry.caregiverId) ?? entry.caregiverId.slice(0, 8);
                  const dayLabel = formatShortDay(entry.clockInAt, localeTag);
                  const inLabel = formatClockTime(entry.clockInAt, localeTag);
                  const outTime = entry.clockOutAt
                    ? formatClockTime(entry.clockOutAt, localeTag)
                    : null;
                  const outLabel =
                    outTime &&
                    entry.clockOutAt &&
                    crossesLocalMidnight(entry.clockInAt, entry.clockOutAt)
                      ? t('clockIn.receiptNextDay', { time: outTime })
                      : (outTime ?? t('careHours.inProgressValue'));
                  const durationLabel =
                    entry.status === 'OPEN'
                      ? '—'
                      : formatDurationCompact(computeDurationMs(entry.clockInAt, entry.clockOutAt));

                  return (
                    <View
                      key={entry.id}
                      className={`flex-row items-center px-4 py-3 ${
                        idx > 0 ? 'border-t border-brand-border/50' : ''
                      }`}
                    >
                      <Text
                        numberOfLines={1}
                        className="flex-[1.5] pr-2 font-sans-medium text-[13px] text-ink"
                      >
                        {caregiverName}
                      </Text>
                      <Text className="flex-[1.1] font-sans text-[13px] text-ink">{dayLabel}</Text>
                      <Text className="flex-[0.8] font-sans text-[13px] text-ink">{inLabel}</Text>
                      <Text className="flex-1 font-sans text-[13px] text-ink">{outLabel}</Text>
                      <Text className="flex-1 font-sans-semibold text-[13px] text-brand-dark">
                        {durationLabel}
                      </Text>
                      <View className="flex-[1.1] flex-row flex-wrap items-center gap-1">
                        {renderStatusCell(entry, true)}
                      </View>
                    </View>
                  );
                })}

                <View className="flex-row items-center border-t border-brand-border bg-brand-soft/45 px-4 py-3.5">
                  <Text className="flex-[4.4] font-sans-semibold text-[13px] text-ink">
                    {t('careHours.periodTotal')}
                  </Text>
                  <Text className="flex-[2.1] font-serif-semibold text-[16px] text-brand-dark">
                    {formatDurationCompact(filtered.totalMs)}
                  </Text>
                </View>
              </Card>
            ) : (
              <Card variant="outlined" className="overflow-hidden p-0">
                <View className="flex-row items-center justify-between border-b border-brand-border bg-brand-soft/60 px-3.5 py-2.5">
                  <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.caregiver')} · {t('careHours.columns.schedule')}
                  </Text>
                  <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-brand-dark">
                    {t('careHours.columns.duration')} · {t('careHours.columns.status')}
                  </Text>
                </View>

                {filtered.rows.map((entry, idx) => {
                  const caregiverName =
                    caregiverNameById.get(entry.caregiverId) ?? entry.caregiverId.slice(0, 8);
                  const dayLabel = formatShortDay(entry.clockInAt, localeTag);
                  const inLabel = formatClockTime(entry.clockInAt, localeTag);
                  const outTime = entry.clockOutAt
                    ? formatClockTime(entry.clockOutAt, localeTag)
                    : null;
                  const outLabel =
                    outTime &&
                    entry.clockOutAt &&
                    crossesLocalMidnight(entry.clockInAt, entry.clockOutAt)
                      ? t('clockIn.receiptNextDay', { time: outTime })
                      : (outTime ?? t('careHours.inProgressValue'));
                  const durationLabel =
                    entry.status === 'OPEN'
                      ? '—'
                      : formatDurationCompact(computeDurationMs(entry.clockInAt, entry.clockOutAt));
                  const statusNode = renderStatusCell(entry, false);

                  return (
                    <View
                      key={entry.id}
                      className={`gap-1.5 px-3.5 py-3 ${
                        idx > 0 ? 'border-t border-brand-border/50' : ''
                      }`}
                    >
                      <View className="flex-row items-center justify-between gap-2">
                        <Text
                          numberOfLines={1}
                          className="min-w-0 flex-1 font-sans-semibold text-[14px] text-ink"
                        >
                          {caregiverName}
                        </Text>
                        <Text className="font-sans-semibold text-[14px] text-brand-dark">
                          {durationLabel}
                        </Text>
                      </View>

                      <View className="flex-row flex-wrap items-center justify-between gap-2">
                        <Text className="font-sans text-[13px] text-ink-muted">
                          {dayLabel} · {inLabel} → {outLabel}
                        </Text>
                        {statusNode}
                      </View>
                    </View>
                  );
                })}

                <View className="flex-row items-center justify-between gap-3 border-t border-brand-border bg-brand-soft/45 px-3.5 py-3.5">
                  <Text className="min-w-0 flex-1 font-sans-semibold text-[13px] text-ink">
                    {t('careHours.periodTotal')}
                  </Text>
                  <Text className="font-serif-semibold text-[18px] text-brand-dark">
                    {formatDurationCompact(filtered.totalMs)}
                  </Text>
                </View>
              </Card>
            )}
          </>
        )}
      </ScrollView>

      <BottomSheetModal
        visible={pickerOpen === 'caregiver'}
        onClose={() => setPickerOpen(null)}
        dismissLabel={t('actions.close')}
        keyboardAvoiding={false}
      >
        <View className="gap-3">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('careHours.caregiverFilter')}
          </AppText>
          <View className="gap-1.5">
            {caregiverOptions.map((option) => {
              const selected = option.value === selectedCaregiverId;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setSelectedCaregiverId(option.value);
                    setPickerOpen(null);
                  }}
                  className={`min-h-[46px] flex-row items-center justify-between rounded-compact px-3.5 py-2.5 ${
                    selected ? 'bg-brand-soft' : 'bg-surface active:bg-card-gray'
                  }`}
                >
                  <Text
                    className={`font-sans-medium text-[14px] ${
                      selected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {option.label}
                  </Text>
                  {selected ? (
                    <Check size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={pickerOpen === 'period'}
        onClose={() => setPickerOpen(null)}
        dismissLabel={t('actions.close')}
        keyboardAvoiding={false}
      >
        <View className="gap-3">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('careHours.periodFilter')}
          </AppText>
          <View className="gap-1.5">
            {periodOptions.map((option) => {
              const selected = option.value === periodPreset;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setPeriodPreset(option.value);
                    setPickerOpen(null);
                  }}
                  className={`min-h-[46px] flex-row items-center justify-between rounded-compact px-3.5 py-2.5 ${
                    selected ? 'bg-brand-soft' : 'bg-surface active:bg-card-gray'
                  }`}
                >
                  <Text
                    className={`font-sans-medium text-[14px] ${
                      selected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {option.label}
                  </Text>
                  {selected ? (
                    <Check size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={Boolean(reasonEntry)}
        onClose={() => setReasonEntry(null)}
        dismissLabel={t('actions.close')}
        keyboardAvoiding={false}
      >
        {reasonEntry ? (
          <View className="gap-4">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              {t('careHours.reasonModalTitle')}
            </AppText>
            <Card variant="soft" className="gap-2 p-4">
              <Text className="font-sans-semibold text-[14px] text-ink">
                {caregiverNameById.get(reasonEntry.caregiverId) ?? ''}
              </Text>
              <Text className="font-sans text-[14px] leading-[20px] text-ink">
                {reasonEntry.correctionReason ?? '—'}
              </Text>
              {reasonEntry.correctedAt ? (
                <Text className="font-sans text-[12px] text-ink-muted">
                  {t('careHours.correctedAtLabel', {
                    date: new Date(reasonEntry.correctedAt).toLocaleString(localeTag, {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }),
                  })}
                </Text>
              ) : null}
            </Card>
            <Button
              variant="primary"
              size="md"
              fullWidth
              label={t('actions.close')}
              onPress={() => setReasonEntry(null)}
            />
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
