import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Clock, Info, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  NoticeBanner,
  SelectField,
  type SelectOption,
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
import { useCircleTimeEntries, useLiveClock } from '@/hooks/useTimeEntries';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { formatIsoDate } from '@/utils/time';

function formatClockTime(epochMs: number, localeTag: string): string {
  return new Date(epochMs).toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CareHoursScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const nowMs = useLiveClock(entries.some((entry) => entry.status === 'OPEN'));

  const [selectedCaregiverId, setSelectedCaregiverId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  const [reasonEntry, setReasonEntry] = useState<TimeEntryView | null>(null);

  const caregiverOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'ALL', label: t('careHours.allCaregivers') },
      ...caregivers.map((item) => ({
        value: item.id,
        label: item.fullName,
      })),
    ],
    [caregivers, t],
  );

  const filtered = useMemo(
    () =>
      filterCareHours(entries, {
        caregiverId: selectedCaregiverId,
        fromDate,
        toDate,
      }),
    [entries, selectedCaregiverId, fromDate, toDate],
  );

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  }

  function applyWeekPreset() {
    const range = getIsoWeekRangeLocal(new Date());
    setFromDate(range.startDate);
    setToDate(range.endDate);
  }

  function applyMonthPreset() {
    const range = getMonthRangeLocal(new Date());
    setFromDate(range.startDate);
    setToDate(range.endDate);
  }

  function clearDateFilters() {
    setFromDate(null);
    setToDate(null);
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

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-4xl self-center gap-5 px-5 pt-3"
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

            <Card variant="outlined" className="gap-3.5 p-4">
              <View className="gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('careHours.caregiverFilter')}
                </Text>
                <SelectField
                  label={t('careHours.caregiverFilter')}
                  options={caregiverOptions}
                  value={selectedCaregiverId}
                  onChange={setSelectedCaregiverId}
                />
              </View>

              <View className="flex-row flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  label={t('careHours.presets.thisWeek')}
                  onPress={applyWeekPreset}
                />
                <Button
                  variant="outline"
                  size="sm"
                  label={t('careHours.presets.thisMonth')}
                  onPress={applyMonthPreset}
                />
                <Button
                  variant={!fromDate && !toDate ? 'brand' : 'outline'}
                  size="sm"
                  label={t('careHours.presets.all')}
                  onPress={clearDateFilters}
                />
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[13px] text-ink">
                    {t('careHours.fromDate')}
                  </Text>
                  <DatePickerField
                    value={fromDate}
                    placeholder={t('careHours.datePlaceholder')}
                    onChange={setFromDate}
                    onClear={() => setFromDate(null)}
                  />
                </View>
                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[13px] text-ink">
                    {t('careHours.toDate')}
                  </Text>
                  <DatePickerField
                    value={toDate}
                    placeholder={t('careHours.datePlaceholder')}
                    minimumDate={fromDate ?? undefined}
                    onChange={setToDate}
                    onClear={() => setToDate(null)}
                  />
                </View>
              </View>
            </Card>

            <Card variant="soft" className="flex-row items-center justify-between gap-3 p-4">
              <View className="gap-0.5">
                <Text className="font-sans text-[13px] text-ink-muted">
                  {t('careHours.periodTotal')}
                </Text>
                <Text className="font-serif-semibold text-[26px] leading-[32px] text-brand-dark">
                  {formatDurationCompact(filtered.totalMs)}
                </Text>
              </View>
              <Clock size={26} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            </Card>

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
            ) : (
              <Card variant="outlined" className="overflow-hidden p-0">
                <ScrollView horizontal showsHorizontalScrollIndicator>
                  <View className="min-w-[600px]">
                    <View className="flex-row border-b border-brand-border bg-brand-soft/60 px-3.5 py-2.5">
                      <Text className="w-[150px] font-sans-semibold text-[12px] text-brand-dark">
                        {t('careHours.columns.caregiver')}
                      </Text>
                      <Text className="w-[100px] font-sans-semibold text-[12px] text-brand-dark">
                        {t('careHours.columns.day')}
                      </Text>
                      <Text className="w-[80px] font-sans-semibold text-[12px] text-brand-dark">
                        {t('careHours.columns.in')}
                      </Text>
                      <Text className="w-[110px] font-sans-semibold text-[12px] text-brand-dark">
                        {t('careHours.columns.out')}
                      </Text>
                      <Text className="w-[100px] font-sans-semibold text-[12px] text-brand-dark">
                        {t('careHours.columns.duration')}
                      </Text>
                    </View>

                    {filtered.rows.map((entry, idx) => {
                      const caregiverName =
                        caregiverNameById.get(entry.caregiverId) ?? entry.caregiverId.slice(0, 8);
                      const dayLabel = formatIsoDate(toLocalIsoDate(entry.clockInAt));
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
                      const durationLabel = formatDurationCompact(
                        computeDurationMs(entry.clockInAt, entry.clockOutAt, nowMs),
                      );
                      const hasBadges =
                        entry.status === 'OPEN' ||
                        entry.status === 'CORRECTED' ||
                        entry.isPendingSync;

                      return (
                        <View
                          key={entry.id}
                          className={`px-3.5 py-3 ${
                            idx > 0 ? 'border-t border-brand-border/50' : ''
                          }`}
                        >
                          <View className="flex-row items-center">
                            <Text
                              numberOfLines={1}
                              className="w-[150px] pr-2 font-sans-medium text-[13px] text-ink"
                            >
                              {caregiverName}
                            </Text>
                            <Text className="w-[100px] font-sans text-[13px] text-ink">
                              {dayLabel}
                            </Text>
                            <Text className="w-[80px] font-sans text-[13px] text-ink">
                              {inLabel}
                            </Text>
                            <Text className="w-[110px] font-sans text-[13px] text-ink">
                              {outLabel}
                            </Text>
                            <Text className="w-[100px] font-sans-semibold text-[13px] text-brand-dark">
                              {durationLabel}
                            </Text>
                          </View>

                          {hasBadges ? (
                            <View className="mt-2 flex-row flex-wrap items-center gap-1.5">
                              {entry.status === 'OPEN' ? (
                                <Badge label={t('badges.inProgress')} tone="warning" />
                              ) : null}
                              {entry.status === 'CORRECTED' ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={t('actions.viewReason')}
                                  onPress={() => setReasonEntry(entry)}
                                  className="flex-row items-center gap-1 active:opacity-75"
                                >
                                  <Badge label={t('badges.corrected')} tone="brand" />
                                  <Info
                                    size={14}
                                    color={theme.brand.dark}
                                    strokeWidth={iconStrokes.regular}
                                  />
                                </Pressable>
                              ) : null}
                              {entry.isPendingSync ? (
                                <Badge label={t('badges.pendingSync')} tone="neutral" />
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </Card>
            )}
          </>
        )}
      </ScrollView>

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
