import { ActivityIndicator, Text, View } from 'react-native';
import { useColdStartStatus } from '@/hooks/useColdStartStatus';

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

  if (!isWakingUp) {
    return null;
  }

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={`flex-row items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 ${className}`}
    >
      <View className="mt-0.5">
        <ActivityIndicator size="small" color="#b45309" />
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-sm font-semibold text-amber-900">Despertando el servidor…</Text>
          <Text className="text-xs font-medium text-amber-700">{elapsedSeconds}s</Text>
        </View>
        <Text className="text-xs leading-4 text-amber-800">
          {activeAction
            ? 'El servidor estaba en reposo por inactividad (plan gratuito). El arranque inicial suele tardar entre 30 y 60 segundos; tu petición continuará automáticamente.'
            : 'Iniciando el servidor en segundo plano tras inactividad (puede tardar hasta 1 minuto).'}
        </Text>
      </View>
    </View>
  );
}
