import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Stethoscope,
  WifiOff,
  X,
} from 'lucide-react-native';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  type BadgeTone,
} from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ElderlyLinkingStatusPanel } from '@/components/ui/ElderlyLinkingStatusPanel';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { AGENDA_TASK_STATUS_LABELS, type AgendaTaskStatus } from '@/domain/elderlyAgenda';
import { resolveElderlyLinkingStatus } from '@/domain/elderlyLinkingStatus';
import { addDays, toIsoDate, todayIso } from '@/domain/recurrence';
import { t as translate } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { useAgendaTasks } from '@/hooks/useAgendaTasks';
import { useDayAgendaVisits } from '@/hooks/useDayAgendaVisits';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconStrokes, palette, useRoleTheme } from '@/theme';
import { formatIsoDate, formatTime } from '@/utils/time';

function capitalizeFirst(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Monday-first short weekday names, e.g. "Lun" … "Dom". */
function calendarWeekdays(locale: string): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  // 1 January 2024 was a Monday.
  return Array.from({ length: 7 }, (_, index) =>
    capitalizeFirst(formatter.format(new Date(2024, 0, 1 + index)).replace(/\.$/, '')),
  );
}

function parseIsoParts(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month: month || 1, day: day || 1 };
}

function formatSelectedDateLabel(date: string): string {
  try {
    const { year, month, day } = parseIsoParts(date);
    const formatted = new Date(year, month - 1, day).toLocaleDateString(getDateBcp47Tag(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return capitalizeFirst(formatted);
  } catch {
    return formatIsoDate(date);
  }
}

function formatCompactDateLabel(date: string): string {
  try {
    const { year, month, day } = parseIsoParts(date);
    const formatted = new Date(year, month - 1, day).toLocaleDateString(getDateBcp47Tag(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return capitalizeFirst(formatted);
  } catch {
    return formatIsoDate(date);
  }
}

function formatMonthHeading(year: number, monthIndex: number): string {
  try {
    const formatted = new Date(year, monthIndex, 1).toLocaleDateString(getDateBcp47Tag(), {
      month: 'long',
      year: 'numeric',
    });
    return capitalizeFirst(formatted);
  } catch {
    return `${monthIndex + 1}/${year}`;
  }
}

function getRelativeDayTag(selectedDate: string, today: string): string {
  if (selectedDate === today) {
    return translate('elderly:agenda.relative.today');
  }
  if (selectedDate === addDays(today, -1)) {
    return translate('elderly:agenda.relative.yesterday');
  }
  if (selectedDate === addDays(today, 1)) {
    return translate('elderly:agenda.relative.tomorrow');
  }
  return translate('elderly:agenda.relative.selected');
}

function taskBadgeTone(status: AgendaTaskStatus): BadgeTone {
  switch (status) {
    case 'PENDING':
      return 'warning';
    case 'COMPLETED':
      return 'brand';
    default:
      return 'neutral';
  }
}

type ElderlyCalendarSheetProps = {
  visible: boolean;
  selectedDate: string;
  today: string;
  onSelectDate: (isoDate: string) => void;
  onClose: () => void;
};

function ElderlyCalendarSheetContent({
  selectedDate,
  today,
  onSelectDate,
  onClose,
}: Omit<ElderlyCalendarSheetProps, 'visible'>) {
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation(['elderly', 'common']);
  const language = i18n.language;
  const initialParts = parseIsoParts(selectedDate);
  const [viewMonth, setViewMonth] = useState(() => ({
    year: initialParts.year,
    monthIndex: initialParts.month - 1,
  }));

  const monthTitle = useMemo(() => {
    void language;
    return formatMonthHeading(viewMonth.year, viewMonth.monthIndex);
  }, [viewMonth.year, viewMonth.monthIndex, language]);
  const weekdays = useMemo(() => {
    void language;
    return calendarWeekdays(getDateBcp47Tag());
  }, [language]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.monthIndex, 1);
    const totalDays = new Date(viewMonth.year, viewMonth.monthIndex + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: {
      key: string;
      dayNumber: number | null;
      isoDate: string | null;
      isSelected: boolean;
      isToday: boolean;
    }[] = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({
        key: `empty-${i}`,
        dayNumber: null,
        isoDate: null,
        isSelected: false,
        isToday: false,
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      const isoDate = toIsoDate(new Date(viewMonth.year, viewMonth.monthIndex, day));
      cells.push({
        key: isoDate,
        dayNumber: day,
        isoDate,
        isSelected: isoDate === selectedDate,
        isToday: isoDate === today,
      });
    }

    return cells;
  }, [viewMonth.year, viewMonth.monthIndex, selectedDate, today]);

  function changeMonth(delta: number) {
    setViewMonth((current) => {
      const next = new Date(current.year, current.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  }

  function handlePickDate(isoDate: string) {
    onSelectDate(isoDate);
    onClose();
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissLabel={t('calendar.close')}
      keyboardAvoiding={false}
      maxHeight="90%"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-brand-border/60" />

      <View className="mb-4 flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <IconBadge
            tone="brand"
            size={40}
            icon={
              <CalendarDays size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            }
          />
          <AppText
            variant="sectionTitle"
            tone="brandDark"
            accessibilityRole="header"
            className="flex-1"
            numberOfLines={1}
          >
            {t('calendar.title')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calendar.close')}
          hitSlop={8}
          onPress={onClose}
          className="h-11 w-11 items-center justify-center rounded-full bg-card-gray active:opacity-75"
        >
          <X size={20} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="mb-4 flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calendar.previousMonth')}
            hitSlop={6}
            onPress={() => changeMonth(-1)}
            className="h-12 w-12 items-center justify-center rounded-full bg-brand-soft active:opacity-75"
          >
            <ChevronLeft size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </Pressable>
          <Text className="flex-1 text-center font-serif-semibold text-[20px] leading-[26px] text-ink">
            {monthTitle}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calendar.nextMonth')}
            hitSlop={6}
            onPress={() => changeMonth(1)}
            className="h-12 w-12 items-center justify-center rounded-full bg-brand-soft active:opacity-75"
          >
            <ChevronRight size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>

        <View className="mb-2 flex-row">
          {weekdays.map((weekday) => (
            <View key={weekday} className="w-[14.285%] items-center py-1">
              <Text className="font-sans-semibold text-[13px] leading-[18px] text-ink-muted">
                {weekday}
              </Text>
            </View>
          ))}
        </View>

        <View className="flex-row flex-wrap">
          {calendarCells.map((cell) => {
            if (cell.dayNumber === null || !cell.isoDate) {
              return <View key={cell.key} className="h-12 w-[14.285%]" />;
            }
            const isoDate = cell.isoDate;
            const fullDateLabel = formatSelectedDateLabel(isoDate);

            return (
              <View key={cell.key} className="h-12 w-[14.285%] items-center justify-center p-0.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    cell.isToday ? t('calendar.todayA11y', { date: fullDateLabel }) : fullDateLabel
                  }
                  accessibilityState={{ selected: cell.isSelected }}
                  onPress={() => handlePickDate(isoDate)}
                  className={[
                    'h-11 w-11 items-center justify-center rounded-full',
                    cell.isSelected
                      ? 'bg-brand-dark'
                      : cell.isToday
                        ? 'border-2 border-brand-dark bg-brand-soft'
                        : 'active:bg-brand-soft',
                  ].join(' ')}
                >
                  <Text
                    className={[
                      'text-[17px] leading-[22px]',
                      cell.isSelected
                        ? 'font-sans-bold text-white'
                        : cell.isToday
                          ? 'font-sans-bold text-brand-dark'
                          : 'font-sans-medium text-ink',
                    ].join(' ')}
                  >
                    {cell.dayNumber}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <View className="mt-5 gap-3">
          <Button
            variant="brand"
            size="lg"
            fullWidth
            className="min-h-14"
            label={t('calendar.goToday')}
            onPress={() => handlePickDate(today)}
          />
          <Button
            variant="outline"
            size="lg"
            fullWidth
            className="min-h-14"
            label={t('common:actions.close')}
            onPress={onClose}
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

function ElderlyCalendarSheet({ visible, ...rest }: ElderlyCalendarSheetProps) {
  if (!visible) {
    return null;
  }
  return <ElderlyCalendarSheetContent {...rest} />;
}

export default function ElderlyAgendaScreen() {
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation(['elderly', 'common']);
  const language = i18n.language;
  const { activeElderlyId, isLoading: membershipLoading } = useActiveElderly();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const sync = useSyncStatus();
  const agenda = useAgendaTasks(selectedDate, activeElderlyId);
  const visits = useDayAgendaVisits(selectedDate, activeElderlyId);

  const today = todayIso();
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const fullDateLabel = useMemo(() => {
    void language;
    return formatSelectedDateLabel(selectedDate);
  }, [selectedDate, language]);
  const compactDateLabel = useMemo(() => {
    void language;
    return formatCompactDateLabel(selectedDate);
  }, [selectedDate, language]);
  const relativeDayTag = getRelativeDayTag(selectedDate, today);

  const quickDays = [
    { key: 'yesterday', label: t('agenda.relative.yesterday'), iso: yesterday },
    { key: 'today', label: t('agenda.relative.today'), iso: today },
    { key: 'tomorrow', label: t('agenda.relative.tomorrow'), iso: tomorrow },
  ] as const;

  const isSyncing = sync.status === 'syncing' || sync.status === 'pending';
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const visitsDownloading =
    Boolean(activeElderlyId) && visits.queryState === 'downloading' && isSyncing;
  const visitsNeverDownloaded =
    Boolean(activeElderlyId) && visits.queryState === 'never_downloaded';
  const linkingPhase = resolveElderlyLinkingStatus({
    activeElderlyId,
    connection: sync.connection,
    status: sync.status,
    lastSyncedAt: sync.lastSyncedAt,
  });

  function retryTasks() {
    agenda.retry();
    void sync.retry();
  }

  function retryVisits() {
    visits.retry();
    void sync.retry();
  }

  if (membershipLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body1" tone="muted">
          {t('agenda.loading')}
        </AppText>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="gap-1">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {t('agenda.title')}
          </AppText>
          <Text className="font-sans text-[16px] leading-[23px] text-ink-muted">
            {t('agenda.subtitle')}
          </Text>
        </View>

        {linkingPhase === 'active' && offline ? (
          <Card variant="outlined" className="rounded-card p-4">
            <View accessibilityRole="alert" className="flex-row items-start gap-3">
              <IconBadge
                tone="neutral"
                size={38}
                icon={
                  <WifiOff
                    color={theme.neutral.muted}
                    size={18}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <Text className="flex-1 font-sans text-[16px] leading-[23px] text-ink">
                {t('agenda.offline')}
              </Text>
            </View>
          </Card>
        ) : null}

        {linkingPhase !== 'active' ? (
          <ElderlyLinkingStatusPanel
            phase={linkingPhase}
            onRetry={() => {
              void sync.retry();
            }}
            onIntroduceCode={() => setJoinOpen(true)}
          />
        ) : (
          <>
            <Card variant="soft" className="gap-4 p-4">
              <View className="flex-row items-center gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agenda.previousDay')}
                  onPress={() => setSelectedDate((current) => addDays(current, -1))}
                  className="h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-border bg-surface active:opacity-80"
                >
                  <ChevronLeft
                    color={theme.brand.dark}
                    size={26}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agenda.selectedDateA11y', { date: fullDateLabel })}
                  onPress={() => setCalendarOpen(true)}
                  className="min-h-14 flex-1 items-center justify-center rounded-compact px-2 py-1 active:bg-surface/60"
                >
                  <Text className="font-sans-semibold text-[13px] uppercase tracking-wide text-brand-dark">
                    {relativeDayTag}
                  </Text>
                  <Text
                    numberOfLines={2}
                    className="mt-0.5 text-center font-serif-semibold text-[21px] leading-[26px] text-ink"
                  >
                    {compactDateLabel}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agenda.nextDay')}
                  onPress={() => setSelectedDate((current) => addDays(current, 1))}
                  className="h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-border bg-surface active:opacity-80"
                >
                  <ChevronRight
                    color={theme.brand.dark}
                    size={26}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
              </View>

              <View className="flex-row gap-2">
                {quickDays.map((item) => {
                  const isSelected = selectedDate === item.iso;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityLabel={t('agenda.quickDayA11y', {
                        label: item.label,
                        date: formatSelectedDateLabel(item.iso),
                      })}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setSelectedDate(item.iso)}
                      className={[
                        'min-h-12 flex-1 items-center justify-center rounded-pill px-3 py-2.5',
                        isSelected
                          ? 'bg-brand-dark'
                          : 'border-[1.5px] border-brand-border bg-surface active:opacity-80',
                      ].join(' ')}
                    >
                      <Text
                        className={[
                          'font-sans-semibold text-[16px] leading-[20px]',
                          isSelected ? 'text-white' : 'text-ink',
                        ].join(' ')}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Button
                variant="outline"
                size="lg"
                fullWidth
                className="min-h-14"
                label={t('agenda.pickOtherDate')}
                leftIcon={
                  <CalendarDays
                    color={theme.brand.dark}
                    size={20}
                    strokeWidth={iconStrokes.regular}
                  />
                }
                onPress={() => setCalendarOpen(true)}
              />
            </Card>

            <View className="gap-3">
              <AppText variant="sectionTitle" tone="brandDark" accessibilityRole="header">
                {t('agenda.tasks')}
              </AppText>
              {agenda.error ? (
                <View className="gap-4 rounded-card border border-red-200 bg-red-50 p-4">
                  <Text
                    accessibilityRole="alert"
                    className="font-sans-medium text-[16px] leading-[23px] text-red-800"
                  >
                    {agenda.error}
                  </Text>
                  <Button
                    variant="outline"
                    size="lg"
                    fullWidth
                    className="min-h-14 border-red-200"
                    textClassName="font-sans-semibold text-red-700"
                    label={t('common:actions.retry')}
                    accessibilityLabel={t('agenda.retryTasksA11y')}
                    leftIcon={
                      <RefreshCw
                        color={palette.status.danger}
                        size={18}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    onPress={retryTasks}
                  />
                </View>
              ) : agenda.isLoading ? (
                <Card variant="outlined" className="items-center gap-3 rounded-card px-5 py-6">
                  <ActivityIndicator color={theme.brand.primary} />
                  <Text className="text-center font-sans text-[16px] leading-[22px] text-ink-muted">
                    {t('agenda.loadingTasks')}
                  </Text>
                </Card>
              ) : agenda.tasks.length === 0 ? (
                <Card variant="muted" className="px-5 py-6">
                  <Text className="text-center font-sans text-[16px] leading-[23px] text-ink-muted">
                    {t('agenda.noTasks')}
                  </Text>
                </Card>
              ) : (
                agenda.tasks.map((task) => (
                  <View
                    key={task.key}
                    accessibilityLabel={
                      task.scheduledTime
                        ? t('agenda.taskWithTimeA11y', {
                            title: task.title,
                            time: formatTime(task.scheduledTime),
                            status: AGENDA_TASK_STATUS_LABELS[task.status],
                          })
                        : t('agenda.taskA11y', {
                            title: task.title,
                            status: AGENDA_TASK_STATUS_LABELS[task.status],
                          })
                    }
                  >
                    <Card variant="outlined" className="rounded-card p-4">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="font-sans-semibold text-[18px] leading-[24px] text-ink">
                          {task.title}
                        </Text>
                        <Badge
                          label={AGENDA_TASK_STATUS_LABELS[task.status]}
                          tone={taskBadgeTone(task.status)}
                          textClassName="font-sans-semibold text-[13px]"
                        />
                      </View>
                      {task.description ? (
                        <Text className="mt-1.5 font-sans text-[16px] leading-[22px] text-ink-muted">
                          {task.description}
                        </Text>
                      ) : null}
                      {task.scheduledTime ? (
                        <View className="mt-2.5 flex-row items-center gap-2">
                          <Clock
                            color={theme.brand.dark}
                            size={18}
                            strokeWidth={iconStrokes.regular}
                          />
                          <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
                            {formatTime(task.scheduledTime)}
                          </Text>
                        </View>
                      ) : (
                        <Text className="mt-2 font-sans text-[16px] leading-[22px] text-ink-muted">
                          {t('agenda.noTime')}
                        </Text>
                      )}
                    </Card>
                  </View>
                ))
              )}
            </View>

            <View className="gap-3">
              <AppText variant="sectionTitle" tone="brandDark" accessibilityRole="header">
                {t('agenda.visits')}
              </AppText>
              {visits.error ? (
                <View className="gap-4 rounded-card border border-red-200 bg-red-50 p-4">
                  <Text
                    accessibilityRole="alert"
                    className="font-sans-medium text-[16px] leading-[23px] text-red-800"
                  >
                    {visits.error}
                  </Text>
                  <Button
                    variant="outline"
                    size="lg"
                    fullWidth
                    className="min-h-14 border-red-200"
                    textClassName="font-sans-semibold text-red-700"
                    label={t('common:actions.retry')}
                    accessibilityLabel={t('agenda.retryVisitsA11y')}
                    leftIcon={
                      <RefreshCw
                        color={palette.status.danger}
                        size={18}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    onPress={retryVisits}
                  />
                </View>
              ) : visitsDownloading ? (
                <Card variant="outlined" className="items-center gap-3 rounded-card px-5 py-6">
                  <ActivityIndicator color={theme.brand.primary} />
                  <Text className="text-center font-sans text-[16px] leading-[22px] text-ink-muted">
                    {t('agenda.downloadingVisits')}
                  </Text>
                </Card>
              ) : visitsNeverDownloaded ? (
                <Card variant="outlined" className="items-center gap-4 rounded-card px-5 py-6">
                  <IconBadge
                    tone="brand"
                    size={48}
                    icon={
                      <CalendarDays
                        color={theme.brand.dark}
                        size={24}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                  />
                  <Text className="text-center font-sans text-[16px] leading-[23px] text-ink">
                    {t('agenda.visitsNeverDownloaded')}
                  </Text>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    className="min-h-14"
                    label={t('common:actions.retry')}
                    onPress={retryVisits}
                  />
                </Card>
              ) : visits.isLoading ? (
                <Card variant="outlined" className="items-center gap-3 rounded-card px-5 py-6">
                  <ActivityIndicator color={theme.brand.primary} />
                  <Text className="text-center font-sans text-[16px] leading-[22px] text-ink-muted">
                    {t('agenda.loadingVisits')}
                  </Text>
                </Card>
              ) : visits.visits.length === 0 ? (
                <Card variant="muted" className="px-5 py-6">
                  <Text className="text-center font-sans text-[16px] leading-[23px] text-ink-muted">
                    {t('agenda.noVisits')}
                  </Text>
                </Card>
              ) : (
                visits.visits.map((visit) => {
                  const professionalName = visit.professional?.trim();
                  const professionalLabel = professionalName
                    ? t('agenda.professional', { name: professionalName })
                    : t('agenda.professionalMissing');
                  return (
                    <View
                      key={visit.id}
                      accessibilityLabel={t('agenda.visitA11y', {
                        title: visit.title,
                        date: formatIsoDate(visit.visitDate),
                        time: formatTime(visit.startTime),
                        professional: professionalLabel,
                      })}
                    >
                      <Card variant="outlined" className="rounded-card p-4">
                        <Text className="font-sans-semibold text-[18px] leading-[24px] text-ink">
                          {visit.title}
                        </Text>
                        <View className="mt-2.5 flex-row flex-wrap items-center gap-x-4 gap-y-1.5">
                          <View className="flex-row items-center gap-1.5">
                            <CalendarDays
                              color={theme.neutral.muted}
                              size={18}
                              strokeWidth={iconStrokes.regular}
                            />
                            <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
                              {formatIsoDate(visit.visitDate)}
                            </Text>
                          </View>
                          <View className="flex-row items-center gap-1.5">
                            <Clock
                              color={theme.neutral.muted}
                              size={18}
                              strokeWidth={iconStrokes.regular}
                            />
                            <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
                              {formatTime(visit.startTime)}
                            </Text>
                          </View>
                        </View>
                        <View className="mt-2.5 flex-row items-start gap-2">
                          <Stethoscope
                            color={theme.brand.dark}
                            size={18}
                            strokeWidth={iconStrokes.regular}
                            style={{ marginTop: 2 }}
                          />
                          <Text className="flex-1 font-sans text-[16px] leading-[22px] text-ink">
                            {professionalLabel}
                          </Text>
                        </View>
                      </Card>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      <ElderlyCalendarSheet
        visible={calendarOpen}
        selectedDate={selectedDate}
        today={today}
        onSelectDate={setSelectedDate}
        onClose={() => setCalendarOpen(false)}
      />

      <JoinCircleModal
        visible={joinOpen}
        onJoined={() => {
          setJoinOpen(false);
          void runSyncSafe();
        }}
        onClose={() => setJoinOpen(false)}
      />
    </View>
  );
}
