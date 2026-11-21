import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { ui } from '@/constants/theme';
import type { ElderlyLinkingPhase } from '@/domain/elderlyLinkingStatus';

type Props = {
  phase: Exclude<ElderlyLinkingPhase, 'active'>;
  onRetry: () => void;
  onIntroduceCode: () => void;
};

/** Shared linking gate for elderly Medicación and Tareas y visitas. */
export function ElderlyLinkingStatusPanel({ phase, onRetry, onIntroduceCode }: Props) {
  if (phase === 'checking') {
    return (
      <View
        accessibilityLabel="Comprobando tu vinculación"
        className="items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-8"
      >
        <ActivityIndicator color="#0f766e" accessibilityLabel="Comprobando" />
        <Text className="text-center text-base text-slate-600">Comprobando tu vinculación…</Text>
      </View>
    );
  }

  if (phase === 'needs_connection') {
    return (
      <View
        accessibilityRole="alert"
        className="flex-row items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
      >
        <WifiOff color="#475569" size={18} />
        <Text className="flex-1 text-base leading-5 text-slate-700">
          Se necesita conexión para comprobar tu vinculación.
        </Text>
      </View>
    );
  }

  if (phase === 'sync_error') {
    return (
      <View className="gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <Text accessibilityRole="alert" className="text-base text-amber-950">
          No se pudo comprobar tu vinculación. Reinténtalo.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reintentar comprobación de vinculación"
          className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-white px-4"
          onPress={onRetry}
        >
          <RefreshCw color="#92400e" size={16} />
          <Text className="text-base font-semibold text-amber-950">Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
      <Text accessibilityRole="alert" className="text-base text-amber-950">
        Tu vinculación no está activa. Pide a tu coordinador familiar una nueva invitación e
        introduce el código aquí.
      </Text>
      <Pressable
        accessibilityRole="button"
        className={`min-h-12 ${ui.primaryButton}`}
        onPress={onIntroduceCode}
      >
        <Text className={ui.buttonText}>Introducir código de invitación</Text>
      </Pressable>
    </View>
  );
}
