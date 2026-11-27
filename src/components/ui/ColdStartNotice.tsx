import { ActivityIndicator, Text, View } from 'react-native';
import { useColdStartStatus } from '@/hooks/useColdStartStatus';
import { useRoleTheme } from '@/theme';

export type ColdStartNoticeProps = {
  /** Additional message context, e.g. when a user action is actively waiting. */
  activeAction?: boolean;
  className?: string;
};

/**
 * Displays a non-blocking notice whenever an API call or background warm-up
 * detects that the Render free-tier backend is waking up from a cold start.
 */
export function ColdStartNotice({ activeAction = false, className = '' }: ColdStartNoticeProps) {
  const { isWakingUp, elapsedSeconds } = useColdStartStatus();
  const theme = useRoleTheme();

  if (!isWakingUp) {
    return null;
  }

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={[
        'flex-row items-start gap-3 rounded-compact border border-accent-yellow bg-accent-yellow-soft px-4 py-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <View className="mt-0.5 shrink-0">
        <ActivityIndicator size="small" color={theme.neutral.ink} />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="shrink font-sans-semibold text-[13px] leading-[18px] text-ink">
            Despertando el servidor…
          </Text>
          <View className="shrink-0 rounded-pill bg-surface/80 px-2 py-0.5">
            <Text className="font-sans-semibold text-[11px] text-ink">{elapsedSeconds}s</Text>
          </View>
        </View>
        <Text className="font-sans text-[12px] leading-[17px] text-ink">
          {activeAction
            ? 'El servidor estaba en reposo por inactividad (plan gratuito). El arranque inicial suele tardar entre 30 y 60 segundos; tu petición continuará automáticamente.'
            : 'Iniciando el servidor en segundo plano tras inactividad (puede tardar hasta 1 minuto).'}
        </Text>
      </View>
    </View>
  );
}
