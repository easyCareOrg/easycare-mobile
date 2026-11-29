import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { ChevronDown, Plus, X } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { weekdayLabel } from '@/constants/routines';
import {
  ISO_WEEKDAYS,
  needsEndOfMonthQuestion,
  type IsoWeekday,
  type RecurrenceRule,
} from '@/domain/recurrence';
import { iconStrokes, useRoleTheme } from '@/theme';
import { formatIsoDate } from '@/utils/time';

interface RecurrenceFieldsProps {
  rule: RecurrenceRule;
  onChange: (rule: RecurrenceRule) => void;
  /** "yyyy-MM-dd": new dates cannot be earlier. */
  today: string;
}

const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

function askEndOfMonth(
  t: TFunction<['activities', 'common']>,
  day: number,
  onAnswer: (endOfMonth: boolean) => void,
) {
  const message = t('recurrence.endOfMonthDialog.message', { day });
  if (Platform.OS === 'web') {
    onAnswer(window.confirm(message));
    return;
  }
  Alert.alert(t('recurrence.endOfMonthDialog.title'), message, [
    { text: t('recurrence.endOfMonthDialog.onlyDay', { day }), onPress: () => onAnswer(false) },
    { text: t('recurrence.endOfMonthDialog.endOfMonth'), onPress: () => onAnswer(true) },
  ]);
}

function Label({ children }: { children: string }) {
  return <Text className="mb-1.5 mt-4 font-sans-medium text-[13px] text-ink">{children}</Text>;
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
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`items-center rounded-compact border-[1.5px] py-2 ${wide ? 'w-full' : 'w-11'} ${
        selected
          ? 'border-brand-dark bg-brand-dark'
          : 'border-brand-border bg-surface active:bg-brand-soft/40'
      }`}
      onPress={onPress}
    >
      <Text className={`font-sans-semibold text-[14px] ${selected ? 'text-white' : 'text-ink'}`}>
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
  const theme = useRoleTheme();

  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-[48px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5 py-2.5 active:bg-brand-soft/40"
      onPress={onPress}
    >
      <Text className={`font-sans text-[15px] ${isPlaceholder ? 'text-ink-muted' : 'text-ink'}`}>
        {text}
      </Text>
      <ChevronDown color={theme.neutral.ink} size={16} strokeWidth={iconStrokes.regular} />
    </Pressable>
  );
}

/** Fields that depend on the recurrence type, plus the validity period. */
export function RecurrenceFields({ rule, onChange, today }: RecurrenceFieldsProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['activities', 'common']);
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
    askEndOfMonth(t, day, (endOfMonth) =>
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
          <Label>{t('recurrence.fields.weekDaysLabel')}</Label>
          <DropdownField
            isPlaceholder={rule.weekDays.length === 0}
            onPress={() => setOpen((open) => !open)}
            text={
              rule.weekDays.length > 0
                ? rule.weekDays.map(weekdayLabel).join(', ')
                : t('recurrence.fields.weekDaysPlaceholder')
            }
          />
          {isOpen ? (
            <View className="mt-2 flex-row flex-wrap justify-between gap-y-2 rounded-compact border-[1.5px] border-brand-border bg-surface p-2.5">
              {ISO_WEEKDAYS.map((day) => (
                <Chip
                  key={day}
                  label={weekdayLabel(day)}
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
          <Label>{t('recurrence.fields.monthDayLabel')}</Label>
          <DropdownField
            isPlaceholder={!rule.isEndOfMonth && rule.monthDay === null}
            onPress={() => setOpen((open) => !open)}
            text={
              rule.isEndOfMonth
                ? t('recurrence.fields.endOfMonth')
                : rule.monthDay !== null
                  ? t('recurrence.fields.monthDayValue', { day: rule.monthDay })
                  : t('recurrence.fields.monthDayPlaceholder')
            }
          />
          {isOpen ? (
            <View className="mt-2 flex-row flex-wrap gap-2 rounded-compact border-[1.5px] border-brand-border bg-surface p-2.5">
              {MONTH_DAYS.map((day) => (
                <Chip
                  key={day}
                  label={String(day)}
                  onPress={() => selectMonthDay(day)}
                  selected={!rule.isEndOfMonth && rule.monthDay === day}
                />
              ))}
              <Chip
                label={t('recurrence.fields.endOfMonth')}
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
          <Label>{t('recurrence.fields.datesLabel')}</Label>
          {rule.specificDates.length > 0 ? (
            <View className="mb-2.5 flex-row flex-wrap gap-2">
              {rule.specificDates.map((date) => (
                <View
                  key={date}
                  className="flex-row items-center gap-1.5 rounded-pill border border-brand-border bg-brand-soft py-1.5 pl-3 pr-2.5"
                >
                  <Text className="font-sans-medium text-[13px] text-brand-dark">
                    {formatIsoDate(date)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('recurrence.fields.removeDateA11y', {
                      date: formatIsoDate(date),
                    })}
                    hitSlop={8}
                    onPress={() =>
                      update({
                        specificDates: rule.specificDates.filter((current) => current !== date),
                      })
                    }
                  >
                    <X color={theme.brand.dark} size={14} strokeWidth={iconStrokes.regular} />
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
                placeholder={t('recurrence.fields.datePlaceholder')}
                value={pendingDate}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              className={`min-h-[48px] flex-row items-center gap-1.5 rounded-pill px-4 ${
                pendingDate ? 'bg-brand-dark active:opacity-90' : 'bg-card-gray'
              }`}
              disabled={!pendingDate}
              onPress={addPendingDate}
            >
              <Plus
                color={pendingDate ? theme.brand.onPrimary : theme.neutral.muted}
                size={16}
                strokeWidth={2}
              />
              <Text
                className={`font-sans-semibold text-[14px] ${
                  pendingDate ? 'text-white' : 'text-ink-muted'
                }`}
              >
                {t('common:actions.add')}
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Label>{t('recurrence.fields.startLabel')}</Label>
            <DatePickerField
              minimumDate={today}
              onChange={(startDate) => update({ startDate })}
              value={rule.startDate}
            />
          </View>
          <View className="flex-1">
            <Label>{t('recurrence.fields.endLabel')}</Label>
            <DatePickerField
              onChange={(endDate) => update({ endDate })}
              placeholder={t('recurrence.fields.noEndDate')}
              value={rule.endDate}
            />
            {rule.endDate ? (
              <Pressable className="mt-1.5 self-start" onPress={() => update({ endDate: null })}>
                <Text className="font-sans-medium text-[13px] text-brand-dark">
                  {t('recurrence.fields.removeEndDate')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}
