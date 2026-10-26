import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { ChevronDown, Plus, X } from 'lucide-react-native';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { WEEKDAY_LABELS } from '@/constants/routines';
import {
  ISO_WEEKDAYS,
  needsEndOfMonthQuestion,
  type IsoWeekday,
  type RecurrenceRule,
} from '@/domain/recurrence';
import { formatIsoDate } from '@/utils/time';

interface RecurrenceFieldsProps {
  rule: RecurrenceRule;
  onChange: (rule: RecurrenceRule) => void;
  /** "yyyy-MM-dd": new dates cannot be earlier. */
  today: string;
}

const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

function askEndOfMonth(day: number, onAnswer: (endOfMonth: boolean) => void) {
  const message = `No todos los meses tienen día ${day}. ¿Quieres que sea todos los fines de mes?`;
  if (Platform.OS === 'web') {
    onAnswer(window.confirm(message));
    return;
  }
  Alert.alert('Fin de mes', message, [
    { text: `No, solo el día ${day}`, onPress: () => onAnswer(false) },
    { text: 'Sí, fin de mes', onPress: () => onAnswer(true) },
  ]);
}

function Label({ children }: { children: string }) {
  return <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">{children}</Text>;
}

function Chip({
  label,
  selected,
  onPress,
  wide = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  wide?: boolean;
}) {
  return (
    <Pressable
      className={`items-center rounded-xl border py-2.5 ${wide ? 'w-full' : 'w-11'} ${
        selected ? 'border-teal-700 bg-teal-700' : 'border-slate-200 bg-white active:bg-slate-100'
      }`}
      onPress={onPress}
    >
      <Text className={`text-base font-bold ${selected ? 'text-white' : 'text-slate-900'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function DropdownField({
  text,
  isPlaceholder,
  onPress,
}: {
  text: string;
  isPlaceholder: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3"
      onPress={onPress}
    >
      <Text className={`text-base ${isPlaceholder ? 'text-slate-400' : 'text-slate-900'}`}>
        {text}
      </Text>
      <ChevronDown color="#0f172a" size={16} />
    </Pressable>
  );
}

/** Fields that depend on the recurrence type, plus the validity period. */
export function RecurrenceFields({ rule, onChange, today }: RecurrenceFieldsProps) {
  const [isOpen, setOpen] = useState(false);
  const [pendingDate, setPendingDate] = useState<string | null>(null);

  function update(changes: Partial<RecurrenceRule>) {
    onChange({ ...rule, ...changes });
  }

  function toggleWeekday(day: IsoWeekday) {
    const weekDays = rule.weekDays.includes(day)
      ? rule.weekDays.filter((current) => current !== day)
      : [...rule.weekDays, day].sort((a, b) => a - b);
    update({ weekDays });
  }

  function selectMonthDay(day: number) {
    setOpen(false);
    if (!needsEndOfMonthQuestion(day)) {
      update({ monthDay: day, isEndOfMonth: false });
      return;
    }
    askEndOfMonth(day, (endOfMonth) =>
      update(
        endOfMonth
          ? { monthDay: null, isEndOfMonth: true }
          : { monthDay: day, isEndOfMonth: false },
      ),
    );
  }

  function addPendingDate() {
    if (!pendingDate) {
      return;
    }
    if (!rule.specificDates.includes(pendingDate)) {
      update({ specificDates: [...rule.specificDates, pendingDate].sort() });
    }
    setPendingDate(null);
  }

  return (
    <View>
      {rule.recurrence === 'WEEKLY' ? (
        <>
          <Label>Días de la semana *</Label>
          <DropdownField
            isPlaceholder={rule.weekDays.length === 0}
            onPress={() => setOpen((open) => !open)}
            text={
              rule.weekDays.length > 0
                ? rule.weekDays.map((day) => WEEKDAY_LABELS[day]).join(', ')
                : 'Elige los días'
            }
          />
          {isOpen ? (
            <View className="mt-2 flex-row flex-wrap justify-between gap-y-2 rounded-xl border border-slate-200 p-2">
              {ISO_WEEKDAYS.map((day) => (
                <Chip
                  key={day}
                  label={WEEKDAY_LABELS[day]}
                  onPress={() => toggleWeekday(day)}
                  selected={rule.weekDays.includes(day)}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {rule.recurrence === 'MONTHLY' ? (
        <>
          <Label>Día del mes *</Label>
          <DropdownField
            isPlaceholder={!rule.isEndOfMonth && rule.monthDay === null}
            onPress={() => setOpen((open) => !open)}
            text={
              rule.isEndOfMonth
                ? 'Fin de mes'
                : rule.monthDay !== null
                  ? `Día ${rule.monthDay}`
                  : 'Elige un día'
            }
          />
          {isOpen ? (
            <View className="mt-2 flex-row flex-wrap gap-2 rounded-xl border border-slate-200 p-2">
              {MONTH_DAYS.map((day) => (
                <Chip
                  key={day}
                  label={String(day)}
                  onPress={() => selectMonthDay(day)}
                  selected={!rule.isEndOfMonth && rule.monthDay === day}
                />
              ))}
              <Chip
                label="Fin de mes"
                onPress={() => {
                  setOpen(false);
                  update({ monthDay: null, isEndOfMonth: true });
                }}
                selected={rule.isEndOfMonth}
                wide
              />
            </View>
          ) : null}
        </>
      ) : null}

      {rule.recurrence === 'CUSTOM' ? (
        <>
          <Label>Fechas *</Label>
          {rule.specificDates.length > 0 ? (
            <View className="mb-2 flex-row flex-wrap gap-2">
              {rule.specificDates.map((date) => (
                <View
                  key={date}
                  className="flex-row items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 py-2 pl-3 pr-2"
                >
                  <Text className="text-sm font-bold text-slate-700">{formatIsoDate(date)}</Text>
                  <Pressable
                    hitSlop={8}
                    onPress={() =>
                      update({
                        specificDates: rule.specificDates.filter((current) => current !== date),
                      })
                    }
                  >
                    <X color="#475569" size={14} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <View className="flex-row gap-3">
            <View className="flex-1">
              <DatePickerField
                minimumDate={today}
                onChange={setPendingDate}
                placeholder="Elige una fecha"
                value={pendingDate}
              />
            </View>
            <Pressable
              className={`flex-row items-center gap-1.5 rounded-xl px-4 ${
                pendingDate ? 'bg-teal-700 active:bg-teal-800' : 'bg-slate-200'
              }`}
              disabled={!pendingDate}
              onPress={addPendingDate}
            >
              <Plus color={pendingDate ? '#ffffff' : '#64748b'} size={16} strokeWidth={2.5} />
              <Text className={`font-bold ${pendingDate ? 'text-white' : 'text-slate-500'}`}>
                Añadir
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Label>Inicio *</Label>
            <DatePickerField
              minimumDate={today}
              onChange={(startDate) => update({ startDate })}
              value={rule.startDate}
            />
          </View>
          <View className="flex-1">
            <Label>Fin (opcional)</Label>
            <DatePickerField
              onChange={(endDate) => update({ endDate })}
              placeholder="Sin fecha de fin"
              value={rule.endDate}
            />
            {rule.endDate ? (
              <Pressable className="mt-1.5 self-start" onPress={() => update({ endDate: null })}>
                <Text className="text-sm font-bold text-teal-700">Quitar fecha de fin</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}
