import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { LogOut, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { DualRoleGradientSurface } from '@/components/ds';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';

export type OnboardingAccountFooterProps = {
  email?: string | null;
  initial: string;
  isLoggingOut: boolean;
  isDeletingAccount: boolean;
  onLogout: () => void;
  onDeleteAccount: () => void;
  /** Uses the provisional dual-role gradient on the pre-role avatar (onboarding root). */
  dualRoleAvatar?: boolean;
  /** Whether to render a subtle top border divider. Defaults to true. */
  bordered?: boolean;
  className?: string;
};

/**
 * Compact account status bar shared by onboarding root and waiting room
 * (`logout` and `deleteAccount` actions).
 */
export function OnboardingAccountFooter({
  email,
  initial,
  isLoggingOut,
  isDeletingAccount,
  onLogout,
  onDeleteAccount,
  dualRoleAvatar = false,
  bordered = true,
  className,
}: OnboardingAccountFooterProps) {
  const { t } = useTranslation('onboarding');
  const theme = useRoleTheme();
  const busy = isLoggingOut || isDeletingAccount;

  return (
    <View
      style={bordered ? { borderTopWidth: 1, borderTopColor: palette.neutral.border } : undefined}
      className={[bordered ? 'pt-3' : '', className].filter(Boolean).join(' ')}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2.5">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          {dualRoleAvatar ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{
                width: 34,
                height: 34,
                borderWidth: 1,
                borderColor: palette.coordinator.border,
              }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>
                <Text className="font-sans-semibold text-[13px] text-coordinator-dark">
                  {initial}
                </Text>
              </View>
            </DualRoleGradientSurface>
          ) : (
            <View className="h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-brand-soft">
              <Text className="font-sans-semibold text-[13px] text-brand-dark">{initial}</Text>
            </View>
          )}

          <View className="min-w-0 flex-1">
            <Text className="font-sans text-[11px] leading-[14px] text-ink-muted">
              {t('accountFooter.signedInAs')}
            </Text>
            <Text
              numberOfLines={1}
              className="font-sans-medium text-[13px] leading-[18px] text-ink"
            >
              {email ?? t('accountFooter.userFallback')}
            </Text>
          </View>
        </View>

        <View className="shrink-0 flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('accountFooter.deleteAccountA11y')}
            disabled={busy}
            onPress={onDeleteAccount}
            style={({ pressed }) => [{ transform: [{ scale: pressed && !busy ? 0.96 : 1 }] }]}
            className="min-h-[34px] flex-row items-center gap-1.5 rounded-pill border border-red-200 bg-red-50 px-3 py-1.5 active:bg-red-100 disabled:opacity-50"
          >
            {isDeletingAccount ? (
              <ActivityIndicator size="small" color={theme.status.danger} />
            ) : (
              <Trash2 size={14} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            )}
            <Text className="font-sans-medium text-[12px] text-red-700">
              {isDeletingAccount ? t('accountFooter.deleting') : t('accountFooter.delete')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('accountFooter.logoutA11y')}
            disabled={busy}
            onPress={onLogout}
            style={({ pressed }) => [{ transform: [{ scale: pressed && !busy ? 0.96 : 1 }] }]}
            className="min-h-[34px] flex-row items-center gap-1.5 rounded-pill border border-brand-border bg-surface px-3.5 py-1.5 active:bg-brand-soft/40 disabled:opacity-50"
          >
            {isLoggingOut ? (
              <ActivityIndicator size="small" color={theme.brand.dark} />
            ) : (
              <LogOut size={14} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
            )}
            <Text className="font-sans-medium text-[12px] text-ink">
              {isLoggingOut ? t('accountFooter.loggingOut') : t('accountFooter.logout')}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
