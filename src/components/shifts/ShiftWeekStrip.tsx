import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { Card } from '@/components/ds';
import {
  WEEKDAY_LABELS,
  intervalsCoveringDay,
  isoWeekday,
  weekDates,
  type CareShiftRecordLike,
} from '@/domain/careShifts';
import { palette, useRoleTheme } from '@/theme';

type ShiftWeekStripProps = {
  anchorDate: string;
  selectedDate: string;
  today: string;
  records: readonly CareShiftRecordLike[];
  currentUserId: string | null;
  canCoordinate: boolean;
  canCaregive: boolean;
  onSelectDate: (isoDate: string) => void;
};

type DayCoverageInfo = {
  date: string;
  weekdayLabel: string;
  dayNumber: number;
  hasCoverage: boolean;
  hasOwnShift: boolean;
  isSelected: boolean;
  isToday: boolean;
};

export function ShiftWeekStrip({
  anchorDate,
  selectedDate,
  today,
  records,
  currentUserId,
  canCoordinate,
  canCaregive,
  onSelectDate,
}: ShiftWeekStripProps) {
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('shifts');
  const language = i18n.language;
  const isDualRole = canCoordinate && canCaregive;
  const isCaregiverOnly = !canCoordinate && canCaregive;

  const days = useMemo<DayCoverageInfo[]>(() => {
    return weekDates(anchorDate).map((date) => {
      const intervals = intervalsCoveringDay(records, date);
      const hasCoverage = intervals.length > 0;
      const hasOwnShift = Boolean(
        currentUserId && intervals.some((interval) => interval.caregiverId === currentUserId),
      );
      const weekday = WEEKDAY_LABELS[isoWeekday(date)];
      const dayNumber = Number(date.slice(8, 10));

      return {
        date,
        weekdayLabel: weekday,
        dayNumber,
        hasCoverage,
        hasOwnShift,
        isSelected: date === selectedDate,
        isToday: date === today,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- weekday labels follow the language
  }, [anchorDate, records, currentUserId, selectedDate, today, language]);

  const legendItems = useMemo(() => {
    if (isDualRole) {
      return [
        { label: t('weekStrip.ownShift'), bgClass: 'bg-caregiver-border' },
        { label: t('weekStrip.team'), bgClass: 'bg-brand-soft border border-brand-border/70' },
        { label: t('weekStrip.noShifts'), bgClass: 'bg-surface border border-brand-border/40' },
      ];
    }
    if (isCaregiverOnly) {
      return [
        { label: t('weekStrip.ownShift'), bgClass: 'bg-brand-border' },
        { label: t('weekStrip.team'), bgClass: 'bg-brand-soft' },
        { label: t('weekStrip.noShifts'), bgClass: 'bg-surface border border-brand-border/40' },
      ];
    }
    return [
      { label: t('weekStrip.covered'), bgClass: 'bg-brand-border' },
      { label: t('weekStrip.noShifts'), bgClass: 'bg-surface border border-brand-border/40' },
    ];
  }, [isCaregiverOnly, isDualRole, t]);

  return (
    <Card variant="muted" className="gap-3">
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1.5">
        {legendItems.map((item) => (
          <View key={item.label} className="flex-row items-center gap-1.5">
            <View className={`h-3 w-3 rounded-full ${item.bgClass}`} />
            <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
              {item.label}
            </Text>
          </View>
        ))}
      </View>

      <View className="flex-row items-center justify-between gap-1.5">
        {days.map((day) => {
          const useCaregiverAccent = day.hasOwnShift && (isDualRole || isCaregiverOnly);

          let cellBgClass = 'bg-surface';
          let weekdayTextClass = 'text-ink-muted';
          let numberTextClass = 'text-ink-muted';

          if (useCaregiverAccent) {
            cellBgClass = isDualRole ? 'bg-caregiver-border/75' : 'bg-brand-border';
            weekdayTextClass = isDualRole ? 'text-caregiver-dark' : 'text-brand-dark';
            numberTextClass = isDualRole ? 'text-caregiver-dark' : 'text-brand-dark';
          } else if (day.hasCoverage) {
            cellBgClass = isDualRole || isCaregiverOnly ? 'bg-brand-soft' : 'bg-brand-border';
            weekdayTextClass = 'text-ink';
            numberTextClass = 'text-ink';
          }

          const borderColor = day.isSelected
            ? useCaregiverAccent && isDualRole
              ? palette.caregiver.dark
              : theme.brand.dark
            : 'transparent';

          const statusText = day.hasOwnShift
            ? t('weekStrip.a11y.ownShift')
            : day.hasCoverage
              ? t('weekStrip.a11y.covered')
              : t('weekStrip.a11y.noShifts');
          const a11yParams = { weekday: day.weekdayLabel, day: day.dayNumber, status: statusText };
          const a11yLabel = day.isToday
            ? t('weekStrip.a11y.dayToday', a11yParams)
            : t('weekStrip.a11y.day', a11yParams);

          return (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={a11yLabel}
              accessibilityState={{ selected: day.isSelected }}
              onPress={() => onSelectDate(day.date)}
              className="min-w-0 flex-1 active:opacity-80"
            >
              <View
                style={{ borderWidth: 1.5, borderColor }}
                className={`items-center justify-center rounded-[12px] px-0.5 py-2 ${cellBgClass}`}
              >
                <Text
                  numberOfLines={1}
                  className={`font-sans-medium text-[10px] leading-[13px] ${weekdayTextClass}`}
                >
                  {day.weekdayLabel}
                </Text>
                <Text
                  numberOfLines={1}
                  className={`mt-0.5 font-sans-semibold text-[16px] leading-[20px] ${numberTextClass}`}
                >
                  {String(day.dayNumber)}
                </Text>
                <View className="mt-1 h-1.5 items-center justify-center">
                  {day.isToday ? (
                    <View
                      className={`h-1.5 w-1.5 rounded-full ${
                        useCaregiverAccent && isDualRole ? 'bg-caregiver-dark' : 'bg-brand-dark'
                      }`}
                    />
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
