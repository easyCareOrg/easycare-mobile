import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { vars } from 'nativewind';
import { useTranslation } from 'react-i18next';
import { AppText, Button, IconBadge } from '@/components/ds';
import { toLocalDateKey } from '@/domain/logbook';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';

interface LogbookCalendarModalProps {
  visible: boolean;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onClose: () => void;
  /** Set of date keys 'YYYY-MM-DD' that have recorded entries */
  datesWithEntries?: Set<string>;
}

interface LogbookCalendarModalDialogProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onClose: () => void;
  datesWithEntries?: Set<string>;
}

function LogbookCalendarModalDialog({
  selectedDate,
  onSelectDate,
  onClose,
  datesWithEntries,
}: LogbookCalendarModalDialogProps) {
  const { t, i18n } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
  const cssVarsStyle = useMemo(() => vars(theme.cssVariables), [theme]);
  const [viewDate, setViewDate] = useState<Date>(() => new Date(selectedDate));

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today), [today]);
  const selectedKey = useMemo(() => toLocalDateKey(selectedDate), [selectedDate]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const weekdayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(getDateBcp47Tag(i18n.language), {
      weekday: 'narrow',
    });
    return Array.from({ length: 7 }, (_, index) => {
      const label = formatter.format(new Date(2024, 0, 1 + index));
      return label.charAt(0).toUpperCase() + label.slice(1);
    });
  }, [i18n.language]);

  const monthLabel = useMemo(() => {
    const formatted = new Intl.DateTimeFormat(getDateBcp47Tag(i18n.language), {
      month: 'long',
      year: 'numeric',
    }).format(viewDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [viewDate, i18n.language]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const totalDays = lastDayOfMonth.getDate();
    const startDayIndex = (firstDayOfMonth.getDay() + 6) % 7;

    const days: {
      dayNumber: number | null;
      date: Date | null;
      key: string;
      isFuture: boolean;
      isSelected: boolean;
      isToday: boolean;
      hasEntries: boolean;
    }[] = [];

    for (let i = 0; i < startDayIndex; i++) {
      days.push({
        dayNumber: null,
        date: null,
        key: `empty-${i}`,
        isFuture: false,
        isSelected: false,
        isToday: false,
        hasEntries: false,
      });
    }

    const todayMidnight = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    ).getTime();
    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(year, month, d);
      const key = toLocalDateKey(date);
      const isFuture = date.getTime() > todayMidnight;
      days.push({
        dayNumber: d,
        date,
        key,
        isFuture,
        isSelected: key === selectedKey,
        isToday: key === todayKey,
        hasEntries: datesWithEntries ? datesWithEntries.has(key) : false,
      });
    }

    return days;
  }, [year, month, selectedKey, todayKey, today, datesWithEntries]);

  const handlePrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    const nextMonth = new Date(year, month + 1, 1);
    if (
      nextMonth.getFullYear() > today.getFullYear() ||
      (nextMonth.getFullYear() === today.getFullYear() && nextMonth.getMonth() > today.getMonth())
    ) {
      return;
    }
    setViewDate(nextMonth);
  };

  const handleSelectDay = (date: Date) => {
    onSelectDate(date);
    onClose();
  };

  const handlePickToday = () => {
    onSelectDate(new Date());
    onClose();
  };

  const isNextMonthDisabled =
    year > today.getFullYear() || (year === today.getFullYear() && month >= today.getMonth());

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, cssVarsStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calendar.closeA11y')}
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          onPress={onClose}
        />

        <View style={styles.card} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          {/* Header */}
          <View className="mb-4 flex-row items-center justify-between border-b border-brand-border/40 pb-3">
            <View className="mr-2 flex-1 flex-row items-center gap-2.5">
              <IconBadge
                tone="brand"
                size={34}
                icon={
                  <CalendarIcon
                    size={17}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <AppText variant="subtitle" tone="brandDark" className="flex-1" numberOfLines={1}>
                {t('calendar.title')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('calendar.closeA11y')}
              onPress={onClose}
              className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
            >
              <X size={16} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
            </Pressable>
          </View>

          {/* Month Navigation */}
          <View className="mb-4 flex-row items-center justify-between px-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('calendar.prevMonth')}
              onPress={handlePrevMonth}
              className="h-9 w-9 items-center justify-center rounded-full bg-brand-soft active:opacity-75"
            >
              <ChevronLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            </Pressable>
            <Text className="font-sans-semibold text-[15px] text-ink">{monthLabel}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('calendar.nextMonth')}
              onPress={handleNextMonth}
              disabled={isNextMonthDisabled}
              className={`h-9 w-9 items-center justify-center rounded-full bg-brand-soft ${
                isNextMonthDisabled ? 'opacity-30' : 'active:opacity-75'
              }`}
            >
              <ChevronRight size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            </Pressable>
          </View>

          {/* Weekday Headers */}
          <View className="mb-2 flex-row justify-around">
            {weekdayLabels.map((w, idx) => (
              <View key={idx} className="h-7 w-9 items-center justify-center">
                <Text className="font-sans-medium text-[12px] text-ink-muted">{w}</Text>
              </View>
            ))}
          </View>

          {/* Days Grid */}
          <View className="flex-row flex-wrap justify-start">
            {calendarDays.map((item) => {
              if (item.dayNumber === null || !item.date) {
                return <View key={item.key} className="h-10 w-[14.28%]" />;
              }

              return (
                <View key={item.key} className="h-10 w-[14.28%] items-center justify-center p-0.5">
                  <Pressable
                    disabled={item.isFuture}
                    accessibilityRole="button"
                    accessibilityLabel={t('calendar.dayA11y', { day: item.dayNumber })}
                    accessibilityState={{ selected: item.isSelected, disabled: item.isFuture }}
                    onPress={() => item.date && handleSelectDay(item.date)}
                    className={[
                      'relative h-9 w-9 items-center justify-center rounded-full',
                      item.isSelected
                        ? 'bg-brand-dark'
                        : item.isToday
                          ? 'border border-brand-dark bg-brand-soft'
                          : 'active:bg-brand-soft/60',
                      item.isFuture ? 'opacity-25' : '',
                    ].join(' ')}
                  >
                    <Text
                      className={[
                        'text-[12px]',
                        item.isSelected
                          ? 'font-sans-semibold text-white'
                          : item.isToday
                            ? 'font-sans-semibold text-brand-dark'
                            : 'font-sans-medium text-ink',
                      ].join(' ')}
                    >
                      {item.dayNumber}
                    </Text>

                    {item.hasEntries && !item.isSelected ? (
                      <View className="absolute bottom-1 h-1 w-1 rounded-full bg-brand-dark" />
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Footer Actions */}
          <View className="mt-5 flex-row items-center justify-between border-t border-brand-border/40 pt-3">
            <Button
              label={t('calendar.goToToday')}
              variant="brand"
              size="sm"
              onPress={handlePickToday}
            />
            <Button label={t('common:actions.close')} variant="ghost" size="sm" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function LogbookCalendarModal({
  visible,
  selectedDate,
  onSelectDate,
  onClose,
  datesWithEntries,
}: LogbookCalendarModalProps) {
  if (!visible) {
    return null;
  }

  return (
    <LogbookCalendarModalDialog
      selectedDate={selectedDate}
      onSelectDate={onSelectDate}
      onClose={onClose}
      datesWithEntries={datesWithEntries}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: palette.neutral.surface,
    borderRadius: radii.sheet,
    padding: 20,
    elevation: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
  },
});
