import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  RotateCcw,
} from 'lucide-react-native';

interface LogbookDateSelectorProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onOpenCalendar: () => void;
}

function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function formatDateLabel(date: Date): string {
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  if (isSameDay(date, now)) {
    const formatted = new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
    }).format(date);
    return `Hoy, ${formatted}`;
  }

  if (isSameDay(date, yesterday)) {
    const formatted = new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
    }).format(date);
    return `Ayer, ${formatted}`;
  }

  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export default function LogbookDateSelector({
  selectedDate,
  onSelectDate,
  onOpenCalendar,
}: LogbookDateSelectorProps) {
  const isToday = isSameDay(selectedDate, new Date());

  const handlePrevDay = () => {
    const prev = new Date(selectedDate);
    prev.setDate(prev.getDate() - 1);
    onSelectDate(prev);
  };

  const handleNextDay = () => {
    if (isToday) return;
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + 1);
    onSelectDate(next);
  };

  const handleResetToToday = () => {
    onSelectDate(new Date());
  };

  return (
    <View style={styles.container}>
      {/* Centro absoluto: el icono y la fecha siempre quedan exactamente centrados en la tarjeta */}
      <View style={styles.absoluteCenter} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Seleccionar fecha"
          onPress={onOpenCalendar}
          style={styles.centerButton}
        >
          <View style={styles.calendarIconWrapper}>
            <CalendarIcon size={16} color="#0d9488" strokeWidth={2.3} />
          </View>
          <Text style={styles.dateLabel}>{formatDateLabel(selectedDate)}</Text>
        </Pressable>
      </View>

      {/* Fila de controles: izquierda (<) y derecha (Hoy + >) */}
      <View style={styles.controlsRow} pointerEvents="box-none">
        {/* Botón día anterior */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Día anterior"
          onPress={handlePrevDay}
          style={styles.navButton}
        >
          <ChevronLeft size={20} color="#475569" />
        </Pressable>

        {/* Botones derecha */}
        <View style={styles.rightGroup}>
          {!isToday && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver a hoy"
              onPress={handleResetToToday}
              style={styles.todayButton}
            >
              <RotateCcw size={12} color="#0d9488" />
              <Text style={styles.todayText}>Hoy</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Día siguiente"
            onPress={handleNextDay}
            disabled={isToday}
            style={[styles.navButton, isToday ? styles.navButtonDisabled : null]}
          >
            <ChevronRight size={20} color={isToday ? '#cbd5e1' : '#475569'} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    elevation: 1,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    justifyContent: 'center',
    position: 'relative',
  },
  absoluteCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  centerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  calendarIconWrapper: {
    marginRight: 6,
    height: 28,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#f0fdfa', // teal-50
  },
  dateLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
    textTransform: 'capitalize',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  navButton: {
    height: 38,
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: '#f8fafc',
  },
  navButtonDisabled: {
    opacity: 0.35,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayButton: {
    height: 32,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#f0fdfa',
  },
  todayText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f766e',
    marginLeft: 4,
  },
});
