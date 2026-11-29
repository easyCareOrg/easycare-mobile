import type { ReactNode } from 'react';
import {
  Pressable,
  View,
  type AccessibilityRole,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { getCardClassName, type CardVariant } from './variants';

export type CardProps = {
  variant?: CardVariant;
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
};

export function Card({
  variant = 'outlined',
  children,
  className,
  style,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityRole = 'button',
}: CardProps) {
  const classes = getCardClassName(variant, className);

  if (onPress) {
    return (
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          { transform: [{ scale: pressed && !disabled ? 0.985 : 1 }] },
          style,
        ]}
        className={classes}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View className={classes} style={style}>
      {children}
    </View>
  );
}
