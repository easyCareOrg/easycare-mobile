import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { AlertCircle, ArrowRight, Check, Clock3, QrCode, Share2, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { createInvitation, isApiError } from '@/api';
import type { InvitationResponse, Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Button,
  Card,
  CaregiverHandIcon,
  CoCoordinatorShieldIcon,
  DualRoleGradientSurface,
  FamilyCaregiverUsersIcon,
  IconBadge,
  SeniorHeartIcon,
} from '@/components/ds';
import { OnboardingHeader, OnboardingScreenShell } from '@/components/onboarding';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { QrCodeSvg } from '@/components/ui/QrCodeSvg';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse, useOnboardingWizard } from '@/context/OnboardingWizardContext';
import { CareMembership } from '@/database/models';
import { syncDatabase } from '@/database/sync';
import { buildInvitationQrPayload } from '@/domain/invitationQr';
import { t as translate } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';

type InvitePresetId = 'caregiver' | 'coordinator' | 'both' | 'elderly';

type InvitePreset = {
  id: InvitePresetId;
  roles: Role[];
  /** Matches Figma `Invita a tu círculo 3`: card 1 has soft tint, cards 2-4 are outlined. */
  highlighted?: boolean;
};

const PRESETS: readonly InvitePreset[] = [
  {
    id: 'caregiver',
    roles: ['CAREGIVER'],
    highlighted: true,
  },
  {
    id: 'coordinator',
    roles: ['FAMILY_COORDINATOR'],
  },
  {
    id: 'both',
    roles: ['CAREGIVER', 'FAMILY_COORDINATOR'],
  },
  {
    id: 'elderly',
    roles: ['ELDERLY'],
  },
];

function formatExpirationLabel(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return translate('onboarding:invite.expiresFallback');
  }
  const formatted = parsed.toLocaleDateString(getDateBcp47Tag(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return translate('onboarding:invite.expiresOn', { date: formatted });
}

export default function InviteCircleScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useRoleTheme();
  const { updateAuthenticatedUser } = useAuth();
  const { setActiveElderlyId } = useActiveElderly();
  const { draft, pendingCircle, clearPendingCircle } = useOnboardingWizard();
  const [busyPresetId, setBusyPresetId] = useState<InvitePresetId | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [latestInvitation, setLatestInvitation] = useState<InvitationResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generateInFlightRef = useRef(false);
  const finishInFlightRef = useRef(false);

  const elderlyName =
    pendingCircle?.elderlyFirstName || draft.firstName || t('invite.elderlyFallback');
  const elderlyId = pendingCircle?.elderlyId;

  const canFinish = useMemo(
    () => Boolean(pendingCircle?.auth && elderlyId),
    [pendingCircle, elderlyId],
  );

  async function handleGenerate(preset: InvitePreset) {
    if (!elderlyId) {
      setError(t('invite.errors.circleNotFound'));
      return;
    }
    if (generateInFlightRef.current || finishing) {
      return;
    }
    setError(null);
    generateInFlightRef.current = true;
    setBusyPresetId(preset.id);
    try {
      const invitation = await createInvitation(elderlyId, { roles: preset.roles });
      setLatestInvitation(invitation);
      setSheetOpen(true);
    } catch (err) {
      setError(isApiError(err) ? err.message : t('invite.errors.generateFailed'));
    } finally {
      generateInFlightRef.current = false;
      setBusyPresetId(null);
    }
  }

  async function handleShare(invitation: InvitationResponse) {
    try {
      await Share.share({
        message: t('invite.shareMessage', { name: elderlyName, code: invitation.code }),
      });
    } catch {
      // Ignored — user may cancel the share sheet.
    }
  }

  async function handleFinish() {
    if (!pendingCircle || !elderlyId) {
      setError(t('invite.errors.noPendingOnboarding'));
      return;
    }
    if (finishInFlightRef.current) {
      return;
    }
    setError(null);
    finishInFlightRef.current = true;
    setFinishing(true);
    try {
      // Flip auth first so RootNavigator can leave onboarding even if sync is slow/fails.
      await updateAuthenticatedUser(authUserFromAuthResponse(pendingCircle.auth), {
        accessToken: pendingCircle.auth.accessToken,
        refreshToken: pendingCircle.auth.refreshToken ?? null,
      });
      setActiveElderlyId(elderlyId);
      clearPendingCircle();
      try {
        await syncDatabase();
      } catch (syncErr) {
        console.warn('[onboarding] Sync after finish failed; background sync will retry', syncErr);
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : t('invite.errors.finishFailed'),
      );
    } finally {
      finishInFlightRef.current = false;
      setFinishing(false);
    }
  }

  function renderPresetIcon(presetId: InvitePresetId) {
    switch (presetId) {
      case 'caregiver':
        return <CaregiverHandIcon size={24} color={theme.brand.dark} />;
      case 'coordinator':
        return <CoCoordinatorShieldIcon size={24} color={theme.brand.dark} />;
      case 'both':
        return <FamilyCaregiverUsersIcon size={24} color={theme.brand.dark} />;
      case 'elderly':
        return <SeniorHeartIcon size={24} color={theme.brand.dark} />;
    }
  }

  return (
    <>
      <OnboardingScreenShell
        footerBordered={false}
        header={
          <OnboardingHeader
            step={4}
            totalSteps={4}
            backDisabled={finishing || busyPresetId !== null}
            title={t('invite.title')}
            subtitle={
              <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
                <Text className="font-sans-semibold text-ink-muted">
                  {t('invite.subtitleCreated', { name: elderlyName })}
                </Text>
                {t('invite.subtitleRest')}
              </Text>
            }
          />
        }
        footer={
          <View className="items-center py-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('invite.startA11y', { name: elderlyName })}
              accessibilityState={{
                disabled: !canFinish || finishing || busyPresetId !== null,
                busy: finishing,
              }}
              disabled={!canFinish || finishing || busyPresetId !== null}
              onPress={() => {
                void handleFinish();
              }}
              style={({ pressed }) => [
                {
                  width: '100%',
                  maxWidth: 320,
                  transform: [
                    {
                      scale: pressed && canFinish && !finishing && busyPresetId === null ? 0.98 : 1,
                    },
                  ],
                },
              ]}
              className="self-center disabled:opacity-50"
            >
              {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
              <DualRoleGradientSurface tone="strong" borderRadius={radii.pill}>
                <View
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    minHeight: 54,
                    paddingHorizontal: 28,
                    gap: 10,
                  }}
                  className="flex-row items-center justify-center"
                >
                  {finishing ? (
                    <ActivityIndicator size="small" color={theme.brand.onPrimary} />
                  ) : (
                    <>
                      <Text className="font-sans-semibold text-[17px] leading-[22px] text-white">
                        {t('invite.start')}
                      </Text>
                      <ArrowRight
                        size={20}
                        color={theme.brand.onPrimary}
                        strokeWidth={iconStrokes.regular}
                      />
                    </>
                  )}
                </View>
              </DualRoleGradientSurface>
            </Pressable>
          </View>
        }
      >
        <View className="w-full gap-4">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('invite.selectProfile')}
          </AppText>

          {/* 4 Figma role invitation cards (node 628:2926) */}
          <View className="gap-3.5">
            {PRESETS.map((preset) => {
              const isBusy = busyPresetId === preset.id;
              const isDisabled = busyPresetId !== null || finishing;
              const label = t(`invite.presets.${preset.id}.label`);
              const description = t(`invite.presets.${preset.id}.description`);

              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('invite.generateA11y', { label })}
                  accessibilityHint={description}
                  disabled={isDisabled}
                  onPress={() => {
                    void handleGenerate(preset);
                  }}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }] },
                  ]}
                  className={[
                    'min-h-[96px] flex-row items-center justify-between gap-3 rounded-outlined px-4 py-4 disabled:opacity-60',
                    preset.highlighted
                      ? 'bg-brand-soft active:opacity-95'
                      : 'border-[1.5px] border-brand-border bg-surface active:bg-brand-soft/40',
                  ].join(' ')}
                >
                  <View className="min-w-0 flex-1 flex-row items-start gap-3">
                    <View className="mt-0.5 h-6 w-6 shrink-0 items-center justify-center">
                      {renderPresetIcon(preset.id)}
                    </View>
                    <View className="min-w-0 flex-1 gap-1">
                      <Text className="font-sans-medium text-[16px] leading-[21px] text-ink">
                        {label}
                      </Text>
                      <Text className="font-sans text-[12px] leading-[17px] text-ink">
                        {description}
                      </Text>
                    </View>
                  </View>

                  <View className="shrink-0 flex-row items-center gap-1.5 rounded-pill bg-brand-border px-3 py-1.5">
                    {isBusy ? (
                      <ActivityIndicator size="small" color={theme.brand.dark} />
                    ) : (
                      <>
                        <Text className="font-sans-medium text-[11px] leading-[14px] text-brand-dark">
                          {t('invite.inviteChip')}
                        </Text>
                        <ArrowRight
                          size={13}
                          color={theme.brand.dark}
                          strokeWidth={iconStrokes.regular}
                        />
                      </>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Compact reopenable summary if user generated a code and dismissed the QR sheet */}
          {latestInvitation && !sheetOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('invite.viewCodeA11y', { code: latestInvitation.code })}
              onPress={() => setSheetOpen(true)}
              style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              className="flex-row items-center justify-between gap-3 rounded-compact border-[1.5px] border-brand-border bg-brand-soft/70 px-4 py-3 active:opacity-90"
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-3">
                <IconBadge
                  size={36}
                  tone="brand"
                  className="bg-surface"
                  icon={
                    <QrCode size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                  }
                />
                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="font-sans-medium text-[13px] leading-[18px] text-ink"
                  >
                    {t('invite.latestInvitation', {
                      roles: CareMembership.formatRolesLabel(latestInvitation.roles),
                    })}
                  </Text>
                  <Text className="font-mono text-[13px] font-bold tracking-widest text-brand-dark">
                    {latestInvitation.code}
                  </Text>
                </View>
              </View>

              <View className="rounded-pill bg-surface px-3 py-1">
                <Text className="font-sans-medium text-[12px] text-brand-dark">
                  {t('invite.viewQr')}
                </Text>
              </View>
            </Pressable>
          ) : null}

          <ColdStartNotice activeAction={busyPresetId !== null || finishing} />

          {error ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
            >
              <AlertCircle
                size={18}
                color={theme.status.danger}
                strokeWidth={iconStrokes.regular}
              />
              <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
                {error}
              </Text>
            </View>
          ) : null}
        </View>
      </OnboardingScreenShell>

      {/* QR + Manual Code Bottom Sheet */}
      {latestInvitation ? (
        <BottomSheetModal
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          dismissLabel={t('invite.sheet.dismissLabel')}
          maxHeight="88%"
          keyboardAvoiding={false}
          sheetStyle={{ paddingTop: 14 }}
        >
          <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1 flex-row items-center gap-3">
              <IconBadge
                size={42}
                tone="brand"
                icon={
                  <QrCode size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                }
              />
              <View className="min-w-0 flex-1">
                <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                  {t('invite.sheet.title')}
                </AppText>
                <Text
                  numberOfLines={2}
                  className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted"
                >
                  {t('invite.sheet.subtitle', { name: elderlyName })}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common:actions.close')}
              onPress={() => setSheetOpen(false)}
              className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
            >
              <X size={iconSizes.sm} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
            </Pressable>
          </View>

          <ScrollView
            className="mt-4"
            contentContainerClassName="gap-3 pb-2"
            showsVerticalScrollIndicator={false}
          >
            <Card variant="soft" className="items-center p-5">
              <View className="flex-row items-center gap-1.5 rounded-pill bg-brand-dark px-3.5 py-1">
                <Check size={13} color={theme.brand.onPrimary} strokeWidth={2.5} />
                <Text className="font-sans-semibold text-[12px] text-white">
                  {CareMembership.formatRolesLabel(latestInvitation.roles)}
                </Text>
              </View>

              <View className="mt-4 items-center justify-center rounded-card border-[1.5px] border-brand-border bg-surface p-3.5">
                <QrCodeSvg value={buildInvitationQrPayload(latestInvitation.code)} size={184} />
              </View>

              <Text className="mt-3.5 font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                {t('invite.sheet.manualCode')}
              </Text>

              <View className="mt-1.5 w-full items-center justify-center rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-3">
                <Text
                  selectable
                  className="text-center font-mono text-[28px] font-bold tracking-[0.25em] text-brand-dark"
                >
                  {latestInvitation.code}
                </Text>
              </View>

              <View className="mt-3 flex-row items-center gap-1.5">
                <Clock3 size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                <Text className="font-sans-medium text-[12px] text-brand-dark">
                  {formatExpirationLabel(latestInvitation.expiresAt)}
                </Text>
              </View>
            </Card>

            <Button
              label={t('invite.sheet.share')}
              accessibilityLabel={t('invite.sheet.shareA11y')}
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={
                <Share2 size={18} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                void handleShare(latestInvitation);
              }}
            />

            <Button
              label={t('invite.sheet.inviteAnother')}
              accessibilityLabel={t('invite.sheet.inviteAnotherA11y')}
              variant="outline"
              size="md"
              fullWidth
              onPress={() => setSheetOpen(false)}
            />
          </ScrollView>
        </BottomSheetModal>
      ) : null}
    </>
  );
}
