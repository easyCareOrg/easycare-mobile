import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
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
  placeholder?: string;
  /** "yyyy-MM-dd": earliest selectable date in the native picker. */
  minimumDate?: string;
}

/** Native date picker on Android/iOS; plain "yyyy-MM-dd" input on web or when the native module is missing. */
export function DatePickerField({
  value,
  onChange,
  placeholder = 'dd/mm/aaaa',
  minimumDate,
}: DatePickerFieldProps) {
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [text, setText] = useState(value ?? '');

  if (!picker) {
    return (
      <View className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3">
        <TextInput
          className="flex-1 py-3 text-base text-slate-900"
          maxLength={10}
          onChangeText={(next) => {
            setText(next);
            if (isIsoDate(next)) {
              onChange(next);
            }
          }}
          placeholder="aaaa-mm-dd"
          placeholderTextColor="#94a3b8"
          value={text}
        />
        <Calendar color="#0f172a" size={16} />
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
      <Pressable
        className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3"
        onPress={open}
      >
        <Text className={`text-base ${value ? 'text-slate-900' : 'text-slate-400'}`}>
          {value ? formatIsoDate(value) : placeholder}
        </Text>
        <Calendar color="#0f172a" size={16} />
      </Pressable>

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
