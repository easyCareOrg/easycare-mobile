import type { ReactNode } from 'react';
import { Text, View, type GestureResponderEvent } from 'react-native';
import { Card } from './Card';

export type InfoEntryCardProps = {
  title: string;
  description?: string | null;
  /** Render description in italic (used for incident/handover quotes in Figma). */
  italicDescription?: boolean;
  meta?: string | null;
  /** Optional inline badge displayed next to the meta line (e.g. "Personalizada"). */
  metaBadge?: ReactNode;
  leadingIcon?: ReactNode;
  /** Highlighted value on the right (e.g. "60-80 lpm"). */
  trailingValue?: string | null;
  /** Custom right slot (e.g. alert icon + Badge "Pendiente"). */
  trailing?: ReactNode;
  /** Optional footer block below the entry row (e.g. attachment thumbnails/chips). */
  footer?: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  className?: string;
};

/**
 * Outlined info card from Figma (`Tarjetas 1`, node 664:515):
 * covers Incident, Shift Handover, Vital Sign row, and simple Medication row.
 */
export function InfoEntryCard({
  title,
  description,
  italicDescription = false,
  meta,
  metaBadge,
  leadingIcon,
  trailingValue,
  trailing,
  footer,
  onPress,
  className,
}: InfoEntryCardProps) {
  return (
    <Card variant="outlined" onPress={onPress} className={className}>
      <View className="flex-row items-start gap-3">
        {leadingIcon ? <View className="mt-0.5 shrink-0">{leadingIcon}</View> : null}

        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink">
              {title}
            </Text>
            {trailingValue ? (
              <Text className="shrink-0 font-sans-semibold text-[16px] text-brand-dark">
                {trailingValue}
              </Text>
            ) : null}
            {trailing ? (
              <View className="shrink-0 flex-row items-center gap-2">{trailing}</View>
            ) : null}
          </View>

          {description ? (
            <Text
              className={
                italicDescription
                  ? 'mt-1 font-serif-medium-italic text-[14px] leading-[20px] text-ink'
                  : 'mt-1 font-sans text-[13px] leading-[19px] text-ink'
              }
            >
              {description}
            </Text>
          ) : null}

          {metaBadge ? (
            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              {meta ? (
                <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">{meta}</Text>
              ) : null}
              {metaBadge}
            </View>
          ) : meta ? (
            <Text className="mt-2 font-sans text-[12px] leading-[16px] text-ink-muted">{meta}</Text>
          ) : null}
        </View>
      </View>
      {footer ? <View className="mt-3">{footer}</View> : null}
    </Card>
  );
}
