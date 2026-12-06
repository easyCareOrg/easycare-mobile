import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Clock, Info } from 'lucide-react-native';
import { AppText, Badge, Card, NoticeBanner } from '@/components/ds';
import {
  computeDurationMs,
  crossesLocalMidnight,
  formatDurationCompact,
  groupTimeEntriesByDay,
  summarizeCaregiverPeriodTotals,
  type TimeEntryView,
} from '@/domain/timeEntries';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { isoDateToDate } from '@/utils/time';

type Props = {
  entries: TimeEntryView[];
  elderlyNameById: ReadonlyMap<string, string>;
  showElderlyName: boolean;
  nowMs: number;
};

function formatClockTime(epochMs: number, localeTag: string): string {
  return new Date(epochMs).toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDayHeading(isoDate: string, localeTag: string): string {
  return isoDateToDate(isoDate).toLocaleDateString(localeTag, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function MyHoursView({ entries, elderlyNameById, showElderlyName, nowMs }: Props) {
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('timeEntries');
  const localeTag = getDateBcp47Tag(i18n.language);

  const totals = useMemo(() => summarizeCaregiverPeriodTotals(entries, new Date()), [entries]);
  const dayGroups = useMemo(() => groupTimeEntriesByDay(entries), [entries]);

  return (
    <View className="gap-4">
      <View className="flex-row gap-3">
        <Card variant="soft" className="flex-1 gap-1 p-3.5">
          <Text className="font-sans text-[12px] text-ink-muted">{t('myHours.weekTotal')}</Text>
          <Text className="font-serif-semibold text-[22px] leading-[28px] text-brand-dark">
            {formatDurationCompact(totals.weekTotalMs)}
          </Text>
        </Card>
        <Card variant="soft" className="flex-1 gap-1 p-3.5">
          <Text className="font-sans text-[12px] text-ink-muted">{t('myHours.monthTotal')}</Text>
          <Text className="font-serif-semibold text-[22px] leading-[28px] text-brand-dark">
            {formatDurationCompact(totals.monthTotalMs)}
          </Text>
        </Card>
      </View>

      {totals.hasOpenInWeek || totals.hasOpenInMonth ? (
        <NoticeBanner message={t('myHours.includesOpenNote')} />
      ) : null}

      {dayGroups.length === 0 ? (
        <Card variant="muted" className="items-center gap-2 p-6">
          <Clock size={26} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          <AppText variant="subtitle" tone="ink" className="text-center">
            {t('myHours.emptyTitle')}
          </AppText>
          <AppText variant="body2" tone="muted" className="text-center">
            {t('myHours.emptyBody')}
          </AppText>
        </Card>
      ) : (
        <View className="gap-3">
          {dayGroups.map((group) => (
            <Card key={group.date} variant="outlined" className="gap-3 p-4">
              <View className="flex-row items-center justify-between gap-2 border-b border-brand-border/60 pb-2">
                <View className="flex-row items-center gap-2">
                  <CalendarDays
                    size={iconSizes.sm}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                  <Text className="font-sans-semibold text-[15px] capitalize text-ink">
                    {formatDayHeading(group.date, localeTag)}
                  </Text>
                </View>
                <Text className="font-sans-semibold text-[14px] text-brand-dark">
                  {group.totalMs > 0
                    ? formatDurationCompact(group.totalMs)
                    : group.hasOpen
                      ? t('badges.inProgress')
                      : '0 min'}
                </Text>
              </View>

              <View className="gap-3">
                {group.entries.map((entry) => {
                  const elderlyName = elderlyNameById.get(entry.elderlyId) ?? '';
                  const inLabel = formatClockTime(entry.clockInAt, localeTag);
                  const outTime = entry.clockOutAt
                    ? formatClockTime(entry.clockOutAt, localeTag)
                    : null;
                  const outLabel =
                    outTime &&
                    entry.clockOutAt &&
                    crossesLocalMidnight(entry.clockInAt, entry.clockOutAt)
                      ? t('clockIn.receiptNextDay', { time: outTime })
                      : (outTime ?? '—');
                  const durationLabel = formatDurationCompact(
                    computeDurationMs(entry.clockInAt, entry.clockOutAt, nowMs),
                  );

                  return (
                    <View key={entry.id} className="gap-1.5 rounded-compact bg-canvas px-3 py-2.5">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text className="font-sans-semibold text-[14px] text-ink">
                          {inLabel} → {outLabel}
                        </Text>
                        <Text className="font-sans-semibold text-[14px] text-brand-dark">
                          {durationLabel}
                        </Text>
                      </View>

                      {showElderlyName && elderlyName ? (
                        <Text className="font-sans text-[12px] text-ink-muted">{elderlyName}</Text>
                      ) : null}

                      <View className="flex-row flex-wrap gap-1.5 pt-0.5">
                        {entry.status === 'OPEN' ? (
                          <Badge label={t('badges.inProgress')} tone="warning" />
                        ) : null}
                        {entry.status === 'CORRECTED' ? (
                          <Badge label={t('badges.corrected')} tone="brand" />
                        ) : null}
                        {entry.isPendingSync ? (
                          <Badge label={t('badges.pendingSync')} tone="neutral" />
                        ) : null}
                      </View>

                      {entry.status === 'CORRECTED' && entry.correctionReason ? (
                        <View className="mt-1 flex-row items-start gap-1.5 rounded-compact bg-brand-soft/60 px-2.5 py-1.5">
                          <Info
                            size={13}
                            color={theme.brand.dark}
                            strokeWidth={iconStrokes.regular}
                          />
                          <Text className="flex-1 font-sans text-[12px] leading-[17px] text-ink">
                            {t('myHours.reasonLabel', { reason: entry.correctionReason })}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </Card>
          ))}
        </View>
      )}
    </View>
  );
}
