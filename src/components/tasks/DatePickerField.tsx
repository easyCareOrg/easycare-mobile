import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { isIsoDate, toIsoDate } from '@/domain/recurrence';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, useRoleTheme } from '@/theme';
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
  placeholder,
  minimumDate,
}: DatePickerFieldProps) {
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('activities');
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [text, setText] = useState(value ?? '');
  const showClear = Boolean(onClear && value);

  if (!picker) {
    return (
      <View className="min-h-[48px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5">
        <TextInput
          className="flex-1 py-2.5 font-sans text-[15px] text-ink"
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
          placeholder={t('datePicker.inputPlaceholder')}
          placeholderTextColor={theme.neutral.muted}
          value={text}
        />
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('datePicker.clearA11y')}
            className="ml-2 h-8 w-8 items-center justify-center rounded-full active:bg-card-gray"
            onPress={() => {
              setText('');
              onClear?.();
            }}
          >
            <X color={theme.neutral.muted} size={16} strokeWidth={iconStrokes.regular} />
          </Pressable>
        ) : (
          <Calendar color={theme.brand.dark} size={16} strokeWidth={iconStrokes.regular} />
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
          className="min-h-[48px] flex-1 flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5 py-2.5 active:bg-brand-soft/40"
          onPress={open}
        >
          <Text className={`font-sans text-[15px] ${value ? 'text-ink' : 'text-ink-muted'}`}>
            {value ? formatIsoDate(value) : (placeholder ?? t('datePicker.placeholder'))}
          </Text>
          <Calendar color={theme.brand.dark} size={16} strokeWidth={iconStrokes.regular} />
        </Pressable>
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('datePicker.clearA11y')}
            className="h-12 w-12 items-center justify-center rounded-compact border-[1.5px] border-brand-border bg-card-gray active:opacity-75"
            onPress={onClear}
          >
            <X color={theme.neutral.muted} size={18} strokeWidth={iconStrokes.regular} />
          </Pressable>
        ) : null}
      </View>

      {Platform.OS === 'ios' && isIosPickerOpen ? (
        <DateTimePicker
          display="inline"
          locale={getDateBcp47Tag(i18n.language)}
          minimumDate={minimum}
          mode="date"
          onChange={handleChange}
          value={current}
        />
      ) : null}
    </View>
  );
}
