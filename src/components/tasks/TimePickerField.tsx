import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Clock } from 'lucide-react-native';
import { dateToTime, timeToDate } from '@/utils/time';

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

interface TimePickerFieldProps {
  /** "HH:mm" */
  value: string;
  onChange: (value: string) => void;
}

/** Native time picker on Android/iOS; plain "HH:mm" input on web or when the native module is missing. */
export function TimePickerField({ value, onChange }: TimePickerFieldProps) {
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);

  if (!picker) {
    return (
      <View className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3">
        <TextInput
          className="flex-1 py-3 text-base text-slate-900"
          maxLength={5}
          onChangeText={onChange}
          placeholder="HH:mm"
          placeholderTextColor="#94a3b8"
          value={value}
        />
        <Clock color="#0f172a" size={16} />
      </View>
    );
  }

  function handleChange(event: DateTimePickerEvent, date?: Date) {
    if (event.type === 'set' && date) {
      onChange(dateToTime(date));
    }
  }

  const { default: DateTimePicker, DateTimePickerAndroid } = picker;

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: timeToDate(value),
        mode: 'time',
        is24Hour: true,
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
        <Text className="text-base text-slate-900">{value}</Text>
        <Clock color="#0f172a" size={16} />
      </Pressable>

      {Platform.OS === 'ios' && isIosPickerOpen ? (
        <DateTimePicker
          display="spinner"
          is24Hour
          locale="es-ES"
          mode="time"
          onChange={handleChange}
          value={timeToDate(value)}
        />
      ) : null}
    </View>
  );
}
