import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, TouchableWithoutFeedback, StyleSheet } from 'react-native';
import { ChevronLeft, ChevronRight, X, Calendar as CalendarIcon } from 'lucide-react-native';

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

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function LogbookCalendarModalDialog({
  selectedDate,
  onSelectDate,
  onClose,
  datesWithEntries,
}: LogbookCalendarModalDialogProps) {
  // Calendar viewing month/year state
  const [viewDate, setViewDate] = useState<Date>(() => new Date(selectedDate));

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);
  const selectedKey = useMemo(() => toDateKey(selectedDate), [selectedDate]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const monthLabel = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('es-ES', {
      month: 'long',
      year: 'numeric',
    }).format(viewDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [viewDate]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const totalDays = lastDayOfMonth.getDate();

    // Monday = 0, Sunday = 6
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

    // Empty cells before 1st day of month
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

    // Days of month
    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(year, month, d);
      const key = toDateKey(date);
      const isFuture =
        new Date(year, month, d, 0, 0, 0).getTime() >
        new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0).getTime();
      const isSelected = key === selectedKey;
      const isToday = key === todayKey;
      const hasEntries = datesWithEntries ? datesWithEntries.has(key) : false;

      days.push({
        dayNumber: d,
        date,
        key,
        isFuture,
        isSelected,
        isToday,
        hasEntries,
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
    <View style={styles.overlay}>
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      {/* Card Content */}
      <View style={styles.card}>
        {/* Header */}
        <View className="mb-4 flex-row items-center justify-between border-b border-slate-100 pb-3">
          <View className="mr-1 flex-1 flex-row items-center space-x-2">
            <View className="mr-2 h-9 w-9 items-center justify-center rounded-xl bg-teal-50">
              <CalendarIcon size={18} color="#0d9488" strokeWidth={2.2} />
            </View>
            <Text className="flex-1 text-lg font-bold text-slate-800" numberOfLines={2}>
              Seleccionar fecha
            </Text>
          </View>
          <View className="shrink-0 flex-row items-center gap-1">
            <SyncStatusBadge variant="compact" />
            <Pressable
              onPress={onClose}
              className="h-8 w-8 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
            >
              <X size={16} color="#64748b" />
            </Pressable>
          </View>
        </View>

        {/* Month Navigation */}
        <View className="mb-4 flex-row items-center justify-between px-1">
          <Pressable
            onPress={handlePrevMonth}
            className="h-9 w-9 items-center justify-center rounded-xl bg-slate-50 active:bg-slate-100"
          >
            <ChevronLeft size={18} color="#334155" />
          </Pressable>
          <Text className="text-base font-bold text-slate-800">{monthLabel}</Text>
          <Pressable
            onPress={handleNextMonth}
            disabled={isNextMonthDisabled}
            className={`h-9 w-9 items-center justify-center rounded-xl ${
              isNextMonthDisabled ? 'bg-slate-50 opacity-25' : 'bg-slate-50 active:bg-slate-100'
            }`}
          >
            <ChevronRight size={18} color="#334155" />
          </Pressable>
        </View>

        {/* Weekday Headers */}
        <View className="mb-2 flex-row justify-around">
          {WEEKDAYS.map((w, idx) => (
            <View key={idx} className="h-7 w-9 items-center justify-center">
              <Text className="text-xs font-semibold text-slate-400">{w}</Text>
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
                  onPress={() => item.date && handleSelectDay(item.date)}
                  className={`relative h-9 w-9 items-center justify-center rounded-full ${
                    item.isSelected
                      ? 'bg-teal-700 shadow-md shadow-teal-700/30'
                      : item.isToday
                        ? 'border border-teal-600 bg-teal-50/50'
                        : 'active:bg-slate-100'
                  } ${item.isFuture ? 'opacity-20' : ''}`}
                >
                  <Text
                    className={`text-xs ${
                      item.isSelected
                        ? 'font-bold text-white'
                        : item.isToday
                          ? 'font-bold text-teal-800'
                          : 'font-medium text-slate-700'
                    }`}
                  >
                    {item.dayNumber}
                  </Text>

                  {/* Dot indicator if day has entries recorded */}
                  {item.hasEntries && !item.isSelected && (
                    <View className="absolute bottom-1 h-1 w-1 rounded-full bg-teal-600" />
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Footer Actions */}
        <View className="mt-5 flex-row items-center justify-between border-t border-slate-100 pt-3">
          <Pressable
            onPress={handlePickToday}
            className="rounded-xl bg-teal-50 px-3.5 py-2 active:bg-teal-100"
          >
            <Text className="text-xs font-bold text-teal-700">Ir a hoy</Text>
          </Pressable>
          <Pressable
            onPress={onClose}
            className="rounded-xl bg-slate-100 px-4 py-2 active:bg-slate-200"
          >
            <Text className="text-xs font-semibold text-slate-600">Cerrar</Text>
          </Pressable>
        </View>
      </View>
    </View>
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
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    elevation: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
  },
});
