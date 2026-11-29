import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Clock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, useRoleTheme } from '@/theme';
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
  const theme = useRoleTheme();
  const { i18n } = useTranslation();
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);

  if (!picker) {
    return (
      <View className="min-h-[48px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5">
        <TextInput
          className="flex-1 py-2.5 font-sans text-[15px] text-ink"
          maxLength={5}
          onChangeText={onChange}
          placeholder="HH:mm"
          placeholderTextColor={theme.neutral.muted}
          value={value}
        />
        <Clock color={theme.brand.dark} size={16} strokeWidth={iconStrokes.regular} />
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
        className="min-h-[48px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5 py-2.5 active:bg-brand-soft/40"
        onPress={open}
      >
        <Text className="font-sans text-[15px] text-ink">{value}</Text>
        <Clock color={theme.brand.dark} size={16} strokeWidth={iconStrokes.regular} />
      </Pressable>

      {Platform.OS === 'ios' && isIosPickerOpen ? (
        <DateTimePicker
          display="spinner"
          is24Hour
          locale={getDateBcp47Tag(i18n.language)}
          mode="time"
          onChange={handleChange}
          value={timeToDate(value)}
        />
      ) : null}
    </View>
  );
}
