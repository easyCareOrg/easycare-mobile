import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { BADGE_CONTAINER_CLASSES, BADGE_TEXT_CLASSES, type BadgeTone } from './variants';

export type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  className?: string;
  textClassName?: string;
};

export function Badge({ label, tone = 'warning', className, textClassName }: BadgeProps) {
  return (
    <View
      className={[BADGE_CONTAINER_CLASSES[tone], 'self-start', className].filter(Boolean).join(' ')}
    >
      <Text className={[BADGE_TEXT_CLASSES[tone], textClassName].filter(Boolean).join(' ')}>
        {label}
      </Text>
    </View>
  );
}

export type NoticeBannerProps = {
  message: string;
  icon?: ReactNode;
  className?: string;
};

/**
 * Yellow rounded callout banner seen inside expanded medication cards in Figma
 * (e.g. "En ayunas con un vaso de agua", "No se la ha tomado porque se han acabado.").
 */
export function NoticeBanner({ message, icon, className }: NoticeBannerProps) {
  const theme = useRoleTheme();

  return (
    <View
      className={[
        'flex-row items-center gap-2 rounded-[14px] bg-accent-yellow-soft px-3 py-2',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon ?? (
        <AlertCircle
          size={iconSizes.sm}
          color={theme.neutral.ink}
          strokeWidth={iconStrokes.regular}
        />
      )}
      <Text className="flex-1 font-sans text-[12px] leading-[17px] text-ink">{message}</Text>
    </View>
  );
}
