import { useState, type ReactNode, type Ref } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useRoleTheme } from '@/theme';

export type InputProps = TextInputProps & {
  label?: string;
  helperText?: string;
  error?: string | null;
  leftIcon?: ReactNode;
  rightAccessory?: ReactNode;
  containerClassName?: string;
  labelClassName?: string;
  fieldClassName?: string;
  inputClassName?: string;
  inputRef?: Ref<TextInput>;
};

export function Input({
  label,
  helperText,
  error,
  leftIcon,
  rightAccessory,
  containerClassName,
  labelClassName,
  fieldClassName,
  inputClassName,
  inputRef,
  onFocus,
  onBlur,
  multiline,
  ...rest
}: InputProps) {
  const theme = useRoleTheme();
  const [focused, setFocused] = useState(false);

  const borderClass = error
    ? 'border-red-500'
    : focused
      ? 'border-brand-dark'
      : 'border-brand-border';

  return (
    <View className={['w-full gap-1.5', containerClassName].filter(Boolean).join(' ')}>
      {label ? (
        <Text
          className={['font-sans-medium text-[13px] text-ink', labelClassName]
            .filter(Boolean)
            .join(' ')}
        >
          {label}
        </Text>
      ) : null}

      <View
        className={[
          'flex-row items-center gap-2.5 rounded-compact border-[1.5px] bg-surface px-3.5',
          multiline ? 'min-h-[96px] items-start py-3' : 'min-h-[48px] py-2',
          borderClass,
          fieldClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {leftIcon ? <View className={multiline ? 'mt-0.5' : undefined}>{leftIcon}</View> : null}
        <TextInput
          ref={inputRef}
          placeholderTextColor={theme.neutral.muted}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={[
            'flex-1 font-sans text-[15px] text-ink',
            multiline ? 'min-h-[72px]' : '',
            inputClassName,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />
        {rightAccessory}
      </View>

      {error ? (
        <Text className="font-sans text-[12px] text-red-600">{error}</Text>
      ) : helperText ? (
        <Text className="font-sans text-[12px] text-ink-muted">{helperText}</Text>
      ) : null}
    </View>
  );
}
