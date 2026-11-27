import { useMemo } from 'react';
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
  }, [anchorDate, records, currentUserId, selectedDate, today]);

  const legendItems = useMemo(() => {
    if (isDualRole) {
      return [
        { label: 'Tu turno', bgClass: 'bg-caregiver-border' },
        { label: 'Equipo', bgClass: 'bg-brand-soft border border-brand-border/70' },
        { label: 'Sin turnos', bgClass: 'bg-surface border border-brand-border/40' },
      ];
    }
    if (isCaregiverOnly) {
      return [
        { label: 'Tu turno', bgClass: 'bg-brand-border' },
        { label: 'Equipo', bgClass: 'bg-brand-soft' },
        { label: 'Sin turnos', bgClass: 'bg-surface border border-brand-border/40' },
      ];
    }
    return [
      { label: 'Con cobertura', bgClass: 'bg-brand-border' },
      { label: 'Sin turnos', bgClass: 'bg-surface border border-brand-border/40' },
    ];
  }, [isCaregiverOnly, isDualRole]);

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
            ? 'tu turno'
            : day.hasCoverage
              ? 'con cobertura'
              : 'sin turnos';
          const a11yLabel = `${day.weekdayLabel} ${day.dayNumber}, ${statusText}${
            day.isToday ? ', hoy' : ''
          }`;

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
