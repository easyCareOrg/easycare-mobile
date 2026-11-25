import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar, X } from 'lucide-react-native';
import { isIsoDate, toIsoDate } from '@/domain/recurrence';
import { formatIsoDate, isoDateToDate } from '@/utils/time';

type PickerModule = typeof import('@react-native-community/datetimepicker');

/** null if the native binary was built without the picker (rebuild with `npm run android`). */
function loadPicker(): PickerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-community/datetimepicker') as PickerModule;
  } catch {
    return null;
  }
}

const picker = loadPicker();

interface DatePickerFieldProps {
  /** "yyyy-MM-dd", or null when empty. */
  value: string | null;
  onChange: (value: string) => void;
  /** When set with a value, shows a control that calls this to clear the date. */
  onClear?: () => void;
  placeholder?: string;
  /** "yyyy-MM-dd": earliest selectable date in the native picker. */
  minimumDate?: string;
}

/** Native date picker on Android/iOS; plain "yyyy-MM-dd" input on web or when the native module is missing. */
export function DatePickerField({
  value,
  onChange,
  onClear,
  placeholder = 'dd/mm/aaaa',
  minimumDate,
}: DatePickerFieldProps) {
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [text, setText] = useState(value ?? '');
  const showClear = Boolean(onClear && value);

  if (!picker) {
    return (
      <View className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3">
        <TextInput
          className="flex-1 py-3 text-base text-slate-900"
          maxLength={10}
          onChangeText={(next) => {
            setText(next);
            if (next.trim().length === 0 && onClear) {
              onClear();
              return;
            }
            if (isIsoDate(next)) {
              onChange(next);
            }
          }}
          placeholder="aaaa-mm-dd"
          placeholderTextColor="#94a3b8"
          value={text}
        />
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quitar fecha"
            className="ml-2 h-8 w-8 items-center justify-center"
            onPress={() => {
              setText('');
              onClear?.();
            }}
          >
            <X color="#64748b" size={16} />
          </Pressable>
        ) : (
          <Calendar color="#0f172a" size={16} />
        )}
      </View>
    );
  }

  const current = value ? isoDateToDate(value) : new Date();
  const minimum = minimumDate ? isoDateToDate(minimumDate) : undefined;

  function handleChange(event: DateTimePickerEvent, date?: Date) {
    if (event.type === 'set' && date) {
      onChange(toIsoDate(date));
    }
  }

  const { default: DateTimePicker, DateTimePickerAndroid } = picker;

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        minimumDate: minimum,
        onChange: handleChange,
      });
      return;
    }
    setIosPickerOpen((isOpen) => !isOpen);
  }

  return (
    <View>
      <View className="flex-row items-center gap-2">
        <Pressable
          className="min-h-12 flex-1 flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3"
          onPress={open}
        >
          <Text className={`text-base ${value ? 'text-slate-900' : 'text-slate-400'}`}>
            {value ? formatIsoDate(value) : placeholder}
          </Text>
          <Calendar color="#0f172a" size={16} />
        </Pressable>
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quitar fecha"
            className="h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50"
            onPress={onClear}
          >
            <X color="#64748b" size={18} />
          </Pressable>
        ) : null}
      </View>

      {Platform.OS === 'ios' && isIosPickerOpen ? (
        <DateTimePicker
          display="inline"
          locale="es-ES"
          minimumDate={minimum}
          mode="date"
          onChange={handleChange}
          value={current}
        />
      ) : null}
    </View>
  );
}
