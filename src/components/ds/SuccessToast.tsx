import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, X } from 'lucide-react-native';
import { iconStrokes, palette } from '@/theme';

export type SuccessToastProps = {
  message: string;
  visible: boolean;
  onDismiss: () => void;
  durationMs?: number;
};

export function SuccessToast({
  message,
  visible,
  onDismiss,
  durationMs = 4000,
}: SuccessToastProps) {
  const { t } = useTranslation('common');
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);

    return () => clearTimeout(timer);
  }, [visible, onDismiss, durationMs]);

  if (!visible) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: palette.status.successSoft,
        borderColor: `${palette.status.success}33`,
      }}
      className="absolute left-4 right-4 top-2 z-50 flex-row items-center justify-between rounded-card border px-4 py-3 shadow-sm"
    >
      <View className="mr-2 flex-1 flex-row items-center">
        <View className="mr-3 h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface">
          <CheckCircle2
            size={18}
            color={palette.status.success}
            strokeWidth={iconStrokes.regular}
          />
        </View>
        <Text
          style={{ color: palette.status.success }}
          className="flex-1 font-sans-semibold text-[14px] leading-[20px]"
        >
          {message}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('a11y.closeNotification')}
        hitSlop={8}
        className="h-8 w-8 items-center justify-center rounded-full active:opacity-70"
        onPress={onDismiss}
      >
        <X size={16} color={palette.status.success} strokeWidth={iconStrokes.regular} />
      </Pressable>
    </View>
  );
}
