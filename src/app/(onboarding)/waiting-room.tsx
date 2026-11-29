import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Clock, KeyRound, Share2, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  CaregiverHandIcon,
  IconBadge,
  NoticeBanner,
} from '@/components/ds';
import {
  goBackInOnboarding,
  OnboardingAccountFooter,
  OnboardingHeader,
  OnboardingScreenShell,
} from '@/components/onboarding';
import { iconStrokes, useRoleTheme } from '@/theme';

const NEXT_STEPS = [{ id: 'request' }, { id: 'receive' }, { id: 'join' }] as const;

export default function WaitingRoomScreen() {
  const { t } = useTranslation('onboarding');
  const router = useRouter();
  const theme = useRoleTheme();
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const busy = isLoggingOut || isDeletingAccount;

  const userInitial = (user?.firstName?.[0] || user?.email?.[0] || 'E').toUpperCase();
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    t('waitingRoom.fullNameFallback');

  function renderStepIcon(stepId: (typeof NEXT_STEPS)[number]['id']) {
    if (stepId === 'request') {
      return <KeyRound size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />;
    }
    if (stepId === 'receive') {
      return <Share2 size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />;
    }
    return <CaregiverHandIcon size={18} color={theme.brand.dark} />;
  }

  return (
    <OnboardingScreenShell
      header={
        <OnboardingHeader
          badge={t('waitingRoom.badge')}
          onBack={() => goBackInOnboarding(router)}
          backDisabled={busy}
          title={t('waitingRoom.title')}
          subtitle={t('waitingRoom.subtitle')}
        />
      }
      footer={
        <View className="gap-3">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy}
            label={t('waitingRoom.enterCode')}
            accessibilityLabel={t('waitingRoom.enterCodeA11y')}
            rightIcon={
              <ArrowRight
                size={18}
                color={theme.brand.onPrimary}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => router.replace('/join-circle' as Href)}
          />

          <OnboardingAccountFooter
            email={user?.email}
            initial={userInitial}
            isLoggingOut={isLoggingOut}
            isDeletingAccount={isDeletingAccount}
            onLogout={() => {
              void logout();
            }}
            onDeleteAccount={() => {
              void deleteAccount();
            }}
          />
        </View>
      }
    >
      <View className="w-full gap-4">
        {/* Profile Summary Card (Caregiver purple soft tint) */}
        <Card variant="soft" className="gap-3.5 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-3">
              <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-dark">
                <Text className="font-sans-semibold text-[16px] text-white">{userInitial}</Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text
                  numberOfLines={1}
                  className="font-sans-medium text-[16px] leading-[22px] text-ink"
                >
                  {fullName}
                </Text>
                <Text numberOfLines={1} className="font-sans text-[12px] text-ink-muted">
                  {user?.email ?? t('waitingRoom.noEmail')}
                </Text>
              </View>
            </View>

            <Badge
              label={t('waitingRoom.verified')}
              tone="brand"
              className="bg-surface px-2.5 py-1"
              textClassName="text-[11px]"
            />
          </View>

          <View className="flex-row flex-wrap gap-2 border-t border-brand-border/50 pt-3">
            <View className="flex-row items-center gap-1.5 rounded-pill border border-brand-border bg-surface px-3 py-1">
              <ShieldCheck size={12} color={theme.brand.dark} strokeWidth={2} />
              <Text className="font-sans-medium text-[12px] text-brand-dark">
                {t('waitingRoom.profileReady')}
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5 rounded-pill border border-brand-border/60 bg-surface/70 px-3 py-1">
              <Clock size={12} color={theme.neutral.muted} strokeWidth={2} />
              <Text className="font-sans-medium text-[12px] text-ink-muted">
                {t('waitingRoom.pendingLink')}
              </Text>
            </View>
          </View>
        </Card>

        {/* Steps Card: What happens next */}
        <Card variant="outlined" className="gap-4 p-5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('waitingRoom.whatNow')}
          </AppText>

          <View className="gap-3.5">
            {NEXT_STEPS.map((item) => (
              <View key={item.id} className="flex-row items-start gap-3">
                <IconBadge size={36} tone="brand" icon={renderStepIcon(item.id)} />
                <View className="min-w-0 flex-1">
                  <Text className="font-sans-medium text-[14px] leading-[20px] text-ink">
                    {t(`waitingRoom.steps.${item.id}.title`)}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[18px] text-ink-muted">
                    {t(`waitingRoom.steps.${item.id}.description`)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Card>

        <NoticeBanner message={t('waitingRoom.notice')} />
      </View>
    </OnboardingScreenShell>
  );
}
