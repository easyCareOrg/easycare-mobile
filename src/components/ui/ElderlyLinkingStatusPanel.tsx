import { ActivityIndicator, Text, View } from 'react-native';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react-native';
import { Button, Card, IconBadge } from '@/components/ds';
import type { ElderlyLinkingPhase } from '@/domain/elderlyLinkingStatus';
import { iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  phase: Exclude<ElderlyLinkingPhase, 'active'>;
  onRetry: () => void;
  onIntroduceCode: () => void;
};

/** Shared linking gate for elderly Medicación and Tareas y visitas. */
export function ElderlyLinkingStatusPanel({ phase, onRetry, onIntroduceCode }: Props) {
  const theme = useRoleTheme();

  if (phase === 'checking') {
    return (
      <Card variant="outlined" className="rounded-card px-5 py-8">
        <View accessibilityLabel="Comprobando tu vinculación" className="items-center gap-3">
          <ActivityIndicator color={theme.brand.primary} accessibilityLabel="Comprobando" />
          <Text className="text-center font-sans text-[16px] leading-[23px] text-ink-muted">
            Comprobando tu vinculación…
          </Text>
        </View>
      </Card>
    );
  }

  if (phase === 'needs_connection') {
    return (
      <Card variant="outlined" className="rounded-card p-4">
        <View accessibilityRole="alert" className="flex-row items-center gap-3">
          <IconBadge
            tone="neutral"
            size={40}
            icon={
              <WifiOff color={theme.neutral.muted} size={20} strokeWidth={iconStrokes.regular} />
            }
          />
          <Text className="flex-1 font-sans text-[16px] leading-[23px] text-ink">
            Se necesita conexión para comprobar tu vinculación.
          </Text>
        </View>
      </Card>
    );
  }

  if (phase === 'sync_error') {
    return (
      <View className="gap-4 rounded-card border border-accent-yellow bg-accent-yellow-soft p-4">
        <View className="flex-row items-start gap-3">
          <IconBadge
            tone="warning"
            size={40}
            className="bg-surface"
            icon={
              <AlertCircle color={theme.neutral.ink} size={20} strokeWidth={iconStrokes.regular} />
            }
          />
          <Text
            accessibilityRole="alert"
            className="flex-1 font-sans-medium text-[16px] leading-[23px] text-ink"
          >
            No se pudo comprobar tu vinculación. Reinténtalo.
          </Text>
        </View>
        <Button
          variant="outline"
          size="lg"
          fullWidth
          className="min-h-14"
          label="Reintentar"
          accessibilityLabel="Reintentar comprobación de vinculación"
          leftIcon={
            <RefreshCw color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
          }
          onPress={onRetry}
        />
      </View>
    );
  }

  return (
    <View className="gap-4 rounded-card border border-accent-yellow bg-accent-yellow-soft p-4">
      <View className="flex-row items-start gap-3">
        <IconBadge
          tone="warning"
          size={40}
          className="bg-surface"
          icon={
            <AlertCircle color={theme.neutral.ink} size={20} strokeWidth={iconStrokes.regular} />
          }
        />
        <Text
          accessibilityRole="alert"
          className="flex-1 font-sans-medium text-[16px] leading-[23px] text-ink"
        >
          Tu vinculación no está activa. Pide a tu coordinador familiar una nueva invitación e
          introduce el código aquí.
        </Text>
      </View>
      <Button
        variant="primary"
        size="lg"
        fullWidth
        className="min-h-14"
        label="Introducir código de invitación"
        onPress={onIntroduceCode}
      />
    </View>
  );
}
