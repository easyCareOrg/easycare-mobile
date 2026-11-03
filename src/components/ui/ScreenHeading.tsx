import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ui } from '@/constants/theme';

export function ScreenHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <View className="flex-row flex-wrap items-start justify-between gap-3">
      <View className="min-w-48 flex-1">
        <Text accessibilityRole="header" className={ui.title}>
          {title}
        </Text>
        <Text className={ui.subtitle}>{subtitle}</Text>
      </View>
      {action}
    </View>
  );
}
