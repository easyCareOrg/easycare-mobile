import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CheckCircle2, Clock, LogIn, LogOut, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  NoticeBanner,
  SegmentedControl,
  SelectField,
  type SegmentedControlOption,
} from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { captureLocalWriteToken } from '@/database/localWrites';
import { clockIn, clockOut } from '@/database/repositories/timeEntries';
import {
  computeDurationMs,
  crossesLocalMidnight,
  formatDurationCompact,
  formatElapsedTimer,
  type TimeEntryView,
} from '@/domain/timeEntries';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useActiveOpenTimeEntry, useLiveClock, useMyTimeEntries } from '@/hooks/useTimeEntries';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { MyHoursView } from './MyHoursView';

type TabKey = 'clock' | 'hours';

function formatExactTime(epochMs: number, localeTag: string): string {
  return new Date(epochMs).toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatFullDate(epochMs: number, localeTag: string): string {
  return new Date(epochMs).toLocaleDateString(localeTag, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function ClockInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('timeEntries');
  const localeTag = getDateBcp47Tag(i18n.language);

  const { user } = useAuth();
  const userId = user?.userId ?? null;
  const {
    activeElderlyId,
    caregiverElderlyIds,
    availableElderlyIds,
    isLoading: permsLoading,
  } = useCurrentElderlyPermissions();
  const { elderlies, isLoading: elderliesLoading } = useAvailableElderlies();
  const syncStatus = useSyncStatus();

  const { openEntry, isLoading: openLoading } = useActiveOpenTimeEntry(userId);
  const { entries: myEntries } = useMyTimeEntries(userId, availableElderlyIds);
  const nowMs = useLiveClock(Boolean(openEntry));

  const paramTab: TabKey | null =
    params.tab === 'hours' ? 'hours' : params.tab === 'clock' ? 'clock' : null;
  const [tab, setTab] = useState<TabKey>(paramTab ?? 'clock');
  const [prevParamTab, setPrevParamTab] = useState<TabKey | null>(paramTab);
  if (paramTab !== prevParamTab) {
    setPrevParamTab(paramTab);
    if (paramTab) {
      setTab(paramTab);
    }
  }
  const [selectedElderlyId, setSelectedElderlyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOutOpen, setConfirmOutOpen] = useState(false);
  const [receiptEntry, setReceiptEntry] = useState<TimeEntryView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const caregiverElderlies = useMemo(() => {
    const allowed = new Set(caregiverElderlyIds);
    return elderlies.filter((item) => allowed.has(item.id));
  }, [elderlies, caregiverElderlyIds]);

  const elderlyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of elderlies) {
      map.set(item.id, `${item.firstName} ${item.lastName}`.trim());
    }
    return map;
  }, [elderlies]);

  const effectiveTargetElderlyId = useMemo(() => {
    if (caregiverElderlyIds.length === 1) {
      return caregiverElderlyIds[0];
    }
    if (selectedElderlyId && caregiverElderlyIds.includes(selectedElderlyId)) {
      return selectedElderlyId;
    }
    if (activeElderlyId && caregiverElderlyIds.includes(activeElderlyId)) {
      return activeElderlyId;
    }
    return null;
  }, [caregiverElderlyIds, selectedElderlyId, activeElderlyId]);

  const segmentOptions = useMemo<SegmentedControlOption<TabKey>[]>(
    () => [
      { key: 'clock', label: t('tabs.clockIn') },
      { key: 'hours', label: t('tabs.myHours') },
    ],
    [t],
  );

  const caregiverOptions = useMemo(
    () =>
      caregiverElderlies.map((item) => ({
        value: item.id,
        label: `${item.firstName} ${item.lastName}`.trim(),
      })),
    [caregiverElderlies],
  );

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  }

  async function handleClockIn() {
    if (!user || !effectiveTargetElderlyId || submitting) {
      return;
    }
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const token =
        activeElderlyId && activeElderlyId === effectiveTargetElderlyId
          ? captureLocalWriteToken(user.userId, activeElderlyId)
          : null;
      await clockIn({
        user,
        elderlyId: effectiveTargetElderlyId,
        token,
      });
      void runSyncSafe();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmClockOut() {
    if (!user || !openEntry || submitting) {
      return;
    }
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const closed = await clockOut({
        user,
        entryId: openEntry.id,
      });
      setConfirmOutOpen(false);
      setReceiptEntry(closed);
      void runSyncSafe();
    } catch (err) {
      setConfirmOutOpen(false);
      setErrorMessage(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSubmitting(false);
    }
  }

  const isLoading = permsLoading || elderliesLoading || openLoading;
  const canUseClockIn = caregiverElderlyIds.length > 0 || Boolean(openEntry);
  const isOffline = syncStatus.connection === 'offline' || syncStatus.connection === 'unavailable';

  const openElderlyName = openEntry ? (elderlyNameById.get(openEntry.elderlyId) ?? '') : '';
  const openElapsedMs = openEntry ? computeDurationMs(openEntry.clockInAt, null, nowMs) : 0;

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-3"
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
            {t('clockIn.title')}
          </AppText>
          <AppText variant="body2" tone="muted">
            {t('clockIn.subtitle')}
          </AppText>
        </View>

        {isLoading ? (
          <View className="items-center gap-3 py-12">
            <ActivityIndicator color={theme.brand.primary} />
          </View>
        ) : !canUseClockIn ? (
          <Card variant="muted" className="gap-2 p-5">
            <AppText variant="subtitle" tone="ink" accessibilityRole="header">
              {t('clockIn.noCaregiverAccessTitle')}
            </AppText>
            <AppText variant="body2" tone="muted">
              {t('clockIn.noCaregiverAccessBody')}
            </AppText>
          </Card>
        ) : (
          <>
            <SegmentedControl options={segmentOptions} value={tab} onChange={setTab} />

            {isOffline ? (
              <NoticeBanner
                message={t('clockIn.offlineHint')}
                icon={
                  <WifiOff
                    size={iconSizes.sm}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
            ) : null}

            {errorMessage ? (
              <View
                accessibilityRole="alert"
                className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
              >
                <AppText variant="body2" tone="danger">
                  {errorMessage}
                </AppText>
              </View>
            ) : null}

            {tab === 'clock' ? (
              openEntry ? (
                <Card variant="outlined" className="gap-5 border-brand-dark p-5">
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <View className="flex-row items-center gap-2.5">
                      <IconBadge
                        size={40}
                        tone="warning"
                        icon={
                          <Clock
                            size={iconSizes.md}
                            color={theme.neutral.ink}
                            strokeWidth={iconStrokes.regular}
                          />
                        }
                      />
                      <View>
                        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                          {t('clockIn.inProgressTitle')}
                        </AppText>
                        {openElderlyName ? (
                          <Text className="font-sans-medium text-[14px] text-ink">
                            {openElderlyName}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View className="flex-row flex-wrap gap-1.5">
                      <Badge label={t('badges.inProgress')} tone="warning" />
                      {openEntry.isPendingSync ? (
                        <Badge label={t('badges.pendingSync')} tone="neutral" />
                      ) : null}
                    </View>
                  </View>

                  <View className="items-center gap-1 rounded-card bg-brand-soft/75 px-4 py-5">
                    <Text className="font-sans text-[12px] uppercase tracking-wider text-ink-muted">
                      {t('clockIn.elapsedLabel')}
                    </Text>
                    <Text
                      style={{ fontVariant: ['tabular-nums'] }}
                      className="font-serif-semibold text-[40px] leading-[48px] text-brand-dark"
                    >
                      {formatElapsedTimer(openElapsedMs)}
                    </Text>
                    <Text className="mt-1 font-sans text-[13px] text-ink-muted">
                      {t('clockIn.startedAt')}:{' '}
                      <Text className="font-sans-semibold text-ink">
                        {formatExactTime(openEntry.clockInAt, localeTag)}
                      </Text>
                    </Text>
                  </View>

                  <Button
                    variant="danger"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    className="min-h-[60px]"
                    leftIcon={
                      <LogOut
                        size={20}
                        color={theme.status.danger}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    label={t('actions.clockOut')}
                    onPress={() => setConfirmOutOpen(true)}
                  />

                  <AppText variant="body2" tone="muted" className="text-center">
                    {t('clockIn.cannotDoubleOpenHint')}
                  </AppText>
                </Card>
              ) : (
                <Card variant="outlined" className="gap-5 p-5">
                  <View className="gap-1">
                    <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                      {t('clockIn.readyToStart')}
                    </AppText>
                    <AppText variant="body2" tone="muted">
                      {caregiverElderlyIds.length > 1
                        ? t('clockIn.readySubtitleMulti')
                        : t('clockIn.readySubtitleSingle')}
                    </AppText>
                  </View>

                  {caregiverElderlyIds.length > 1 ? (
                    <View className="gap-2">
                      <Text className="font-sans-medium text-[13px] text-ink">
                        {t('clockIn.selectElderlyLabel')}
                      </Text>
                      <SelectField
                        label={t('clockIn.selectElderlyLabel')}
                        options={caregiverOptions}
                        value={effectiveTargetElderlyId}
                        placeholder={t('clockIn.selectElderlyPlaceholder')}
                        onChange={(value) => {
                          setSelectedElderlyId(value);
                          setErrorMessage(null);
                        }}
                      />
                    </View>
                  ) : null}

                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={!effectiveTargetElderlyId}
                    className="min-h-[68px]"
                    leftIcon={
                      <LogIn
                        size={22}
                        color={theme.brand.onPrimary}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    label={t('actions.clockIn')}
                    onPress={() => void handleClockIn()}
                  />
                </Card>
              )
            ) : (
              <MyHoursView
                entries={myEntries}
                elderlyNameById={elderlyNameById}
                showElderlyName={caregiverElderlyIds.length > 1}
                nowMs={nowMs}
              />
            )}
          </>
        )}
      </ScrollView>

      <BottomSheetModal
        visible={confirmOutOpen && Boolean(openEntry)}
        onClose={() => {
          if (!submitting) setConfirmOutOpen(false);
        }}
        dismissDisabled={submitting}
        dismissLabel={t('actions.cancel')}
        keyboardAvoiding={false}
      >
        <View className="gap-4">
          <AppText variant="subtitle" tone="ink" accessibilityRole="header">
            {t('clockIn.confirmOutTitle')}
          </AppText>
          <AppText variant="body2" tone="muted">
            {t('clockIn.confirmOutBody', { name: openElderlyName })}
          </AppText>
          {openEntry ? (
            <Card variant="soft" className="p-3.5">
              <Text className="font-sans-medium text-[14px] text-brand-dark">
                {t('clockIn.confirmOutElapsed', {
                  time: formatExactTime(openEntry.clockInAt, localeTag),
                  duration: formatElapsedTimer(openElapsedMs),
                })}
              </Text>
            </Card>
          ) : null}
          <View className="flex-row gap-3 pt-1">
            <View className="flex-1">
              <Button
                variant="outline"
                size="md"
                fullWidth
                disabled={submitting}
                label={t('actions.cancel')}
                onPress={() => setConfirmOutOpen(false)}
              />
            </View>
            <View className="flex-1">
              <Button
                variant="danger"
                size="md"
                fullWidth
                loading={submitting}
                label={t('actions.confirmClockOut')}
                onPress={() => void handleConfirmClockOut()}
              />
            </View>
          </View>
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={Boolean(receiptEntry)}
        onClose={() => setReceiptEntry(null)}
        dismissLabel={t('actions.close')}
        keyboardAvoiding={false}
      >
        {receiptEntry ? (
          <View className="gap-4">
            <View className="flex-row items-center gap-3">
              <IconBadge
                size={44}
                tone="brand"
                icon={
                  <CheckCircle2
                    size={iconSizes.md}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <View className="min-w-0 flex-1">
                <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                  {t('clockIn.receiptTitle')}
                </AppText>
                <AppText variant="body2" tone="muted">
                  {t('clockIn.receiptSubtitle', {
                    name: elderlyNameById.get(receiptEntry.elderlyId) ?? '',
                  })}
                </AppText>
              </View>
            </View>

            <Card variant="soft" className="gap-2.5 p-4">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-sans text-[13px] text-ink-muted">
                  {t('clockIn.receiptDate')}
                </Text>
                <Text className="font-sans-medium text-[14px] capitalize text-ink">
                  {formatFullDate(receiptEntry.clockInAt, localeTag)}
                </Text>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-sans text-[13px] text-ink-muted">
                  {t('clockIn.receiptIn')}
                </Text>
                <Text className="font-sans-semibold text-[15px] text-ink">
                  {formatExactTime(receiptEntry.clockInAt, localeTag)}
                </Text>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-sans text-[13px] text-ink-muted">
                  {t('clockIn.receiptOut')}
                </Text>
                <Text className="font-sans-semibold text-[15px] text-ink">
                  {receiptEntry.clockOutAt
                    ? crossesLocalMidnight(receiptEntry.clockInAt, receiptEntry.clockOutAt)
                      ? t('clockIn.receiptNextDay', {
                          time: formatExactTime(receiptEntry.clockOutAt, localeTag),
                        })
                      : formatExactTime(receiptEntry.clockOutAt, localeTag)
                    : '—'}
                </Text>
              </View>
              <View className="mt-1 flex-row items-center justify-between gap-2 border-t border-brand-border/60 pt-2.5">
                <Text className="font-sans-semibold text-[14px] text-brand-dark">
                  {t('clockIn.receiptDuration')}
                </Text>
                <Text className="font-serif-semibold text-[20px] text-brand-dark">
                  {formatDurationCompact(
                    computeDurationMs(receiptEntry.clockInAt, receiptEntry.clockOutAt),
                  )}
                </Text>
              </View>
            </Card>

            <NoticeBanner
              message={
                isOffline || receiptEntry.isPendingSync
                  ? t('clockIn.receiptSavedOffline')
                  : t('clockIn.receiptSavedSynced')
              }
            />

            <Button
              variant="primary"
              size="md"
              fullWidth
              label={t('actions.close')}
              onPress={() => setReceiptEntry(null)}
            />
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}
