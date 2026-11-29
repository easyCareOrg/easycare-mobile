import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['home', 'common']);

  if (phase === 'checking') {
    return (
      <Card variant="outlined" className="rounded-card px-5 py-8">
        <View accessibilityLabel={t('shell.linking.checkingA11y')} className="items-center gap-3">
          <ActivityIndicator
            color={theme.brand.primary}
            accessibilityLabel={t('shell.linking.checkingShort')}
          />
          <Text className="text-center font-sans text-[16px] leading-[23px] text-ink-muted">
            {t('shell.linking.checking')}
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
            {t('shell.linking.needsConnection')}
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
            {t('shell.linking.syncError')}
          </Text>
        </View>
        <Button
          variant="outline"
          size="lg"
          fullWidth
          className="min-h-14"
          label={t('common:actions.retry')}
          accessibilityLabel={t('shell.linking.retryA11y')}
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
          {t('shell.linking.inactive')}
        </Text>
      </View>
      <Button
        variant="primary"
        size="lg"
        fullWidth
        className="min-h-14"
        label={t('shell.linking.enterCode')}
        onPress={onIntroduceCode}
      />
    </View>
  );
}
