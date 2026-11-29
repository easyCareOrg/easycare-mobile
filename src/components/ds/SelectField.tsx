import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { iconStrokes, useRoleTheme } from '@/theme';

export type SelectOption = { value: string; label: string; description?: string };

export interface SelectFieldProps {
  label: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  hasError?: boolean;
}

/** Desplegable en línea alineado al Design System (como en RoutineFormSheet). */
export function SelectField({
  label,
  options,
  value,
  onChange,
  placeholder: placeholderProp,
  emptyMessage: emptyMessageProp,
  hasError = false,
}: SelectFieldProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('common');
  const placeholder = placeholderProp ?? t('select.placeholder');
  const emptyMessage = emptyMessageProp ?? t('select.empty');
  const [isOpen, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  const borderClass = hasError
    ? 'border-red-500'
    : isOpen
      ? 'border-brand-dark'
      : 'border-brand-border';

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityState={{ expanded: isOpen }}
        className={`min-h-[48px] flex-row items-center justify-between gap-2 rounded-compact border-[1.5px] bg-surface px-3.5 py-2.5 active:bg-brand-soft/40 ${borderClass}`}
        onPress={() => setOpen((open) => !open)}
      >
        <Text
          className={`flex-1 font-sans text-[15px] ${selected ? 'text-ink' : 'text-ink-muted'}`}
          numberOfLines={1}
        >
          {selected?.label ?? placeholder}
        </Text>
        {isOpen ? (
          <ChevronUp color={theme.neutral.ink} size={16} strokeWidth={iconStrokes.regular} />
        ) : (
          <ChevronDown color={theme.neutral.ink} size={16} strokeWidth={iconStrokes.regular} />
        )}
      </Pressable>

      {isOpen ? (
        <View className="mt-2 overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
          {options.length === 0 ? (
            <Text className="bg-surface px-3.5 py-3 font-sans text-[14px] text-ink-muted">
              {emptyMessage}
            </Text>
          ) : (
            options.map((option) => {
              const isSelected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  className={`min-h-[46px] justify-center px-3.5 py-2.5 active:bg-brand-soft/60 ${
                    isSelected ? 'bg-brand-soft' : 'bg-surface'
                  }`}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <Text
                    className={`font-sans-medium text-[15px] ${
                      isSelected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {option.label}
                  </Text>
                  {option.description ? (
                    <Text className="mt-0.5 font-sans text-[12px] text-ink-muted">
                      {option.description}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}
