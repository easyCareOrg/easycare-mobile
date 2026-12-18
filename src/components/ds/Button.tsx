import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useRoleTheme } from '@/theme';
import {
  getButtonContainerClassName,
  getButtonTextClassName,
  type ButtonSize,
  type ButtonVariant,
} from './variants';

export type ButtonProps = {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
  textClassName?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function Button({
  label,
  onPress,
  variant = 'brand',
  size = 'md',
  leftIcon,
  rightIcon,
  loading = false,
  disabled = false,
  fullWidth = false,
  className,
  textClassName,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useRoleTheme();
  const isDisabled = disabled || loading;

  const spinnerColor =
    variant === 'primary'
      ? theme.brand.onPrimary
      : variant === 'danger'
        ? theme.status.danger
        : variant === 'accent' || variant === 'outline'
          ? theme.neutral.ink
          : theme.brand.dark;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        { transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }] },
        style,
      ]}
      className={getButtonContainerClassName(variant, size, fullWidth, className)}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {leftIcon}
          <Text
            textBreakStrategy="simple"
            className={getButtonTextClassName(variant, size, textClassName)}
          >
            {label}
          </Text>
          {rightIcon}
        </>
      )}
    </Pressable>
  );
}
