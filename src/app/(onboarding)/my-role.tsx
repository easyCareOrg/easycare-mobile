import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowRight, Check } from 'lucide-react-native';
import { createCircle, isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  AppSwitch,
  Badge,
  Button,
  Card,
  CaregiverHandIcon,
  CoCoordinatorShieldIcon,
  DualRoleGradientSurface,
  IconBadge,
  NoticeBanner,
} from '@/components/ds';
import { OnboardingHeader, OnboardingScreenShell } from '@/components/onboarding';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { authUserFromAuthResponse, useOnboardingWizard } from '@/context/OnboardingWizardContext';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';

const COORDINATOR_CAPABILITIES = [
  'myRole.capabilities.routines',
  'myRole.capabilities.inviteCaregivers',
  'myRole.capabilities.emergencyAlerts',
] as const;

const CAREGIVER_CAPABILITIES = [
  'myRole.capabilities.shifts',
  'myRole.capabilities.logbook',
  'myRole.capabilities.medicationCheck',
] as const;

export default function MyRoleScreen() {
  const { t } = useTranslation('onboarding');
  const router = useRouter();
  const theme = useRoleTheme();
  const { updateAuthenticatedUser } = useAuth();
  const { draft, setPendingCircle } = useOnboardingWizard();
  const [alsoCaregiver, setAlsoCaregiver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const personName = draft.firstName?.trim() || null;

  async function handleCreateCircle() {
    if (!draft.firstName || !draft.lastName) {
      setError(t('myRole.errors.missingBasics'));
      return;
    }
    if (inFlightRef.current) {
      return;
    }

    setError(null);
    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const response = await createCircle({
        firstName: draft.firstName,
        lastName: draft.lastName,
        birthDate: draft.birthDate,
        bloodType: draft.bloodType,
        allergies: draft.allergies,
        alsoCaregiver,
      });

      setPendingCircle(response);

      // Keep RootNavigator in onboarding: persist tokens/role but force onboardingComplete=false.
      await updateAuthenticatedUser(
        authUserFromAuthResponse(response.auth, { onboardingComplete: false }),
        {
          accessToken: response.auth.accessToken,
          refreshToken: response.auth.refreshToken ?? null,
        },
      );

      router.push('/invite-circle' as Href);
    } catch (err) {
      setError(isApiError(err) ? err.message : t('myRole.errors.createFailed'));
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  const toggleCardContent = (
    <View style={{ position: 'relative', zIndex: 1 }} className="gap-3.5 p-5">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-start gap-3">
          <View
            className={[
              'h-10 w-10 shrink-0 items-center justify-center rounded-full',
              alsoCaregiver ? 'bg-surface' : 'bg-card-gray',
            ].join(' ')}
          >
            <CaregiverHandIcon
              size={20}
              color={alsoCaregiver ? palette.caregiver.dark : theme.neutral.muted}
            />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
              {t('myRole.alsoCaregiver.title')}
            </Text>
            <Text className="mt-1 font-sans text-[13px] leading-[19px] text-ink-muted">
              {personName
                ? t('myRole.alsoCaregiver.bodyWithName', { name: personName })
                : t('myRole.alsoCaregiver.body')}
            </Text>
          </View>
        </View>

        <View className="shrink-0 items-end gap-1.5">
          {alsoCaregiver ? (
            <View className="rounded-pill bg-caregiver-border/70 px-2.5 py-0.5">
              <Text className="font-sans-semibold text-[11px] text-caregiver-dark">
                {t('myRole.alsoCaregiver.dualRole')}
              </Text>
            </View>
          ) : (
            <Badge
              label={t('myRole.alsoCaregiver.optional')}
              tone="neutral"
              className="px-2.5 py-0.5"
              textClassName="text-[11px]"
            />
          )}
          <View pointerEvents="none">
            <AppSwitch
              value={alsoCaregiver}
              onValueChange={setAlsoCaregiver}
              activeTrackColor={palette.caregiver.dark}
            />
          </View>
        </View>
      </View>

      {/* Persistent capability chips (no height shift on toggle) */}
      <View
        className={[
          'flex-row flex-wrap gap-2 border-t pt-3',
          alsoCaregiver ? 'border-caregiver-border/60' : 'border-brand-border/40',
        ].join(' ')}
      >
        {CAREGIVER_CAPABILITIES.map((labelKey) => (
          <View
            key={labelKey}
            className={[
              'flex-row items-center gap-1.5 rounded-pill border px-3 py-1',
              alsoCaregiver
                ? 'border-caregiver-border bg-surface/90'
                : 'border-brand-border/60 bg-card-gray/60',
            ].join(' ')}
          >
            <Check
              size={12}
              color={alsoCaregiver ? palette.caregiver.dark : theme.neutral.muted}
              strokeWidth={2.5}
            />
            <Text
              className={[
                'text-[12px]',
                alsoCaregiver
                  ? 'font-sans-semibold text-caregiver-dark'
                  : 'font-sans-medium text-ink-muted',
              ].join(' ')}
            >
              {t(labelKey)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <OnboardingScreenShell
      header={
        <OnboardingHeader
          step={3}
          totalSteps={4}
          backDisabled={submitting}
          title={t('myRole.title')}
          subtitle={
            personName ? t('myRole.subtitleWithName', { name: personName }) : t('myRole.subtitle')
          }
        />
      }
      footer={
        <View className="gap-2.5">
          {alsoCaregiver ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.pill}
              style={{
                alignSelf: 'center',
                borderWidth: 1,
                borderColor: palette.caregiver.border,
              }}
            >
              <View
                style={{ position: 'relative', zIndex: 1 }}
                className="flex-row items-center gap-1.5 px-3.5 py-1"
              >
                <Text className="font-sans-medium text-[12px] text-coordinator-dark">
                  {t('myRole.dualRoleChip.coordinator')}
                </Text>
                <Text className="font-sans-medium text-[12px] text-ink-muted">+</Text>
                <Text className="font-sans-medium text-[12px] text-caregiver-dark">
                  {t('myRole.dualRoleChip.caregiver')}
                </Text>
                <Text className="font-sans text-[12px] text-ink-muted">
                  {t('myRole.dualRoleChip.nextInvite')}
                </Text>
              </View>
            </DualRoleGradientSurface>
          ) : null}

          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={submitting}
            label={submitting ? t('myRole.submitting') : t('myRole.submit')}
            accessibilityLabel={t('myRole.submit')}
            rightIcon={
              <ArrowRight
                size={18}
                color={theme.brand.onPrimary}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => {
              void handleCreateCircle();
            }}
          />
        </View>
      }
    >
      <View className="w-full gap-4">
        {/* Primary Role Card: Coordinador Familiar (Coordinator blue soft card) */}
        <Card variant="soft" className="gap-3.5 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-3">
              <IconBadge
                size={40}
                tone="brand"
                className="bg-surface"
                icon={<CoCoordinatorShieldIcon size={20} color={theme.brand.dark} />}
              />
              <View className="min-w-0 flex-1">
                <Text className="font-sans-medium text-[16px] leading-[22px] text-ink">
                  {t('myRole.coordinatorCard.title')}
                </Text>
                <Text className="font-sans-medium text-[12px] leading-[16px] text-brand-dark">
                  {t('myRole.coordinatorCard.subtitle')}
                </Text>
              </View>
            </View>
            <Badge
              label={t('myRole.coordinatorCard.assigned')}
              tone="brand"
              className="bg-surface px-2.5 py-0.5"
              textClassName="text-[11px]"
            />
          </View>

          <Text className="font-sans text-[13px] leading-[19px] text-ink">
            {personName
              ? t('myRole.coordinatorCard.bodyWithName', { name: personName })
              : t('myRole.coordinatorCard.body')}
          </Text>

          <View className="flex-row flex-wrap gap-2 border-t border-brand-border/50 pt-3">
            {COORDINATOR_CAPABILITIES.map((labelKey) => (
              <View
                key={labelKey}
                className="flex-row items-center gap-1.5 rounded-pill border border-brand-border bg-surface px-3 py-1"
              >
                <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
                <Text className="font-sans-medium text-[12px] text-brand-dark">{t(labelKey)}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Interactive Toggle Card: Additive Caregiver role */}
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: alsoCaregiver }}
          accessibilityLabel={t('myRole.alsoCaregiver.a11y')}
          disabled={submitting}
          onPress={() => setAlsoCaregiver((prev) => !prev)}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !submitting ? 0.985 : 1 }] }]}
          className="disabled:opacity-60"
        >
          {alsoCaregiver ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.outlined}
              style={{ borderWidth: 1.5, borderColor: palette.caregiver.border }}
            >
              {toggleCardContent}
            </DualRoleGradientSurface>
          ) : (
            <View className="rounded-outlined border-[1.5px] border-brand-border bg-surface">
              {toggleCardContent}
            </View>
          )}
        </Pressable>

        <NoticeBanner message={t('myRole.notice')} />

        <ColdStartNotice activeAction={submitting} />

        {error ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
          >
            <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
              {error}
            </Text>
          </View>
        ) : null}
      </View>
    </OnboardingScreenShell>
  );
}
