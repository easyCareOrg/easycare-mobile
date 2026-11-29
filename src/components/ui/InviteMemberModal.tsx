import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertCircle,
  Check,
  Clock3,
  Mail,
  QrCode,
  Send,
  Share2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { createInvitation, isApiError } from '@/api';
import type { InvitationResponse, Role } from '@/api/types';
import {
  AppText,
  Badge,
  Button,
  Card,
  CareCircleIcon,
  CaregiverHandIcon,
  DualRoleGradientSurface,
  IconBadge,
  SegmentedControl,
  type SegmentedControlOption,
} from '@/components/ds';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { CareMembership } from '@/database/models';
import { buildInvitationQrPayload } from '@/domain/invitationQr';
import { t as translate } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import { BottomSheetModal } from './BottomSheetModal';
import { QrCodeSvg } from './QrCodeSvg';

type InviteTab = 'qr' | 'email';

type InvitePresetId = 'caregiver' | 'coordinator' | 'both' | 'elderly';

type InvitePreset = {
  id: InvitePresetId;
  label: string;
  description: string;
  roles: Role[];
  badge: string;
};

const PRESET_ROLES: readonly { id: InvitePresetId; roles: Role[] }[] = [
  { id: 'caregiver', roles: ['CAREGIVER'] },
  { id: 'coordinator', roles: ['FAMILY_COORDINATOR'] },
  { id: 'both', roles: ['CAREGIVER', 'FAMILY_COORDINATOR'] },
  { id: 'elderly', roles: ['ELDERLY'] },
];

function formatExpirationLabel(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return translate('careCircle:invite.validSevenDaysSingleUse');
  }
  const formatted = parsed.toLocaleDateString(getDateBcp47Tag(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return translate('careCircle:invite.expiresOnSingleUse', { date: formatted });
}

type Props = {
  visible: boolean;
  elderlyId: string;
  elderlyName: string;
  /** When provided, opens directly showing the QR and 6-char code of an existing pending invitation. */
  initialInvitation?: InvitationResponse | null;
  onInvitationCreated?: (invitation: InvitationResponse) => void;
  onClose: () => void;
};

type ContentProps = Omit<Props, 'visible'>;

function InviteMemberModalContent({
  elderlyId,
  elderlyName,
  initialInvitation = null,
  onInvitationCreated,
  onClose,
}: ContentProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['careCircle', 'common']);
  const inviteTabs = useMemo<readonly SegmentedControlOption<InviteTab>[]>(
    () => [
      { key: 'qr', label: t('invite.tabs.qr') },
      { key: 'email', label: t('invite.tabs.email') },
    ],
    [t],
  );
  const presets = useMemo<InvitePreset[]>(
    () =>
      PRESET_ROLES.map((preset) => ({
        ...preset,
        label: t(`invite.presets.${preset.id}.label`),
        description: t(`invite.presets.${preset.id}.description`),
        badge: t(`invite.presets.${preset.id}.badge`),
      })),
    [t],
  );
  const activeContext = useOptionalActiveElderly();
  const isDualRole = Boolean(activeContext?.canCoordinate && activeContext?.canCaregive);

  const [inviteTab, setInviteTab] = useState<InviteTab>('qr');
  const [activeInvitation, setActiveInvitation] = useState<InvitationResponse | null>(
    initialInvitation,
  );
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isViewingExisting = Boolean(initialInvitation);

  async function handleGenerate(preset: InvitePreset) {
    setError(null);
    setBusyPresetId(preset.id);
    try {
      const created = await createInvitation(elderlyId, { roles: preset.roles });
      setActiveInvitation(created);
      onInvitationCreated?.(created);
    } catch (err) {
      setError(isApiError(err) ? err.message : t('invite.errors.generateFailed'));
    } finally {
      setBusyPresetId(null);
    }
  }

  async function handleShare(invitation: InvitationResponse) {
    try {
      await Share.share({
        message: t('invite.shareMessage', { name: elderlyName, code: invitation.code }),
      }).catch(() => {});
    } catch {
      // Ignored if share sheet is dismissed
    }
  }

  const headerSubtitle = activeInvitation
    ? t('invite.subtitle.ready', { name: elderlyName })
    : inviteTab === 'email'
      ? t('invite.subtitle.email', { name: elderlyName })
      : t('invite.subtitle.choose', { name: elderlyName });

  function renderPresetBadgeIcon(presetId: InvitePreset['id']): ReactNode {
    if (presetId === 'both') {
      return (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface
          tone="soft"
          borderRadius={radii.full}
          className="items-center justify-center"
          style={{
            width: 42,
            height: 42,
            borderWidth: 1,
            borderColor: palette.coordinator.border,
          }}
        >
          <View style={{ position: 'relative', zIndex: 1 }}>
            <UserCheck
              size={20}
              color={palette.coordinator.dark}
              strokeWidth={iconStrokes.regular}
            />
          </View>
        </DualRoleGradientSurface>
      );
    }

    if (presetId === 'caregiver') {
      return (
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: palette.caregiver.soft,
          }}
          className="items-center justify-center"
        >
          <CaregiverHandIcon size={20} color={palette.caregiver.dark} />
        </View>
      );
    }

    if (presetId === 'coordinator') {
      return (
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: palette.coordinator.soft,
          }}
          className="items-center justify-center"
        >
          <Users size={20} color={palette.coordinator.dark} strokeWidth={iconStrokes.regular} />
        </View>
      );
    }

    return (
      <IconBadge
        size={42}
        tone="brand"
        icon={<CareCircleIcon size={20} color={theme.brand.dark} />}
      />
    );
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={busyPresetId !== null}
      dismissLabel={t('invite.closeA11y')}
      maxHeight="88%"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <IconBadge
            size={44}
            tone="brand"
            icon={
              activeInvitation ? (
                <QrCode size={21} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              ) : inviteTab === 'email' ? (
                <Mail size={21} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              ) : (
                <UserPlus size={21} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              )
            }
          />
          <View className="min-w-0 flex-1">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              {activeInvitation ? t('invite.readyTitle') : t('invite.title')}
            </AppText>
            <Text
              className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted"
              numberOfLines={2}
            >
              {headerSubtitle}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          disabled={busyPresetId !== null}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      {!activeInvitation ? (
        <View className="mt-4">
          <SegmentedControl
            options={inviteTabs}
            value={inviteTab}
            dualRole={isDualRole}
            onChange={(nextTab) => {
              if (busyPresetId !== null) return;
              setInviteTab(nextTab);
              setError(null);
            }}
          />
        </View>
      ) : null}

      <ScrollView
        className="mt-4"
        contentContainerClassName="gap-3 pb-2"
        showsVerticalScrollIndicator={false}
      >
        {activeInvitation ? (
          <>
            <Card variant="soft" className="items-center p-5">
              <View className="flex-row items-center gap-1.5 rounded-pill bg-brand-dark px-3.5 py-1">
                <Check size={13} color={theme.brand.onPrimary} strokeWidth={2.5} />
                <Text className="font-sans-semibold text-[12px] text-white">
                  {CareMembership.formatRolesLabel(activeInvitation.roles)}
                </Text>
              </View>

              <View className="mt-4 items-center justify-center rounded-card border-[1.5px] border-brand-border bg-surface p-3.5">
                <QrCodeSvg value={buildInvitationQrPayload(activeInvitation.code)} size={184} />
              </View>

              <Text className="mt-3.5 font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                {t('invite.manualCode')}
              </Text>

              <View className="mt-1.5 w-full items-center justify-center rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-3">
                <Text
                  selectable
                  className="text-center font-mono text-[28px] font-bold tracking-[0.25em] text-brand-dark"
                >
                  {activeInvitation.code}
                </Text>
              </View>

              <View className="mt-3 flex-row items-center gap-1.5">
                <Clock3 size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                <Text className="font-sans-medium text-[12px] text-brand-dark">
                  {formatExpirationLabel(activeInvitation.expiresAt)}
                </Text>
              </View>
            </Card>

            <Button
              label={t('invite.share')}
              accessibilityLabel={t('invite.shareA11y')}
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={
                <Share2 size={18} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                void handleShare(activeInvitation);
              }}
            />

            {!isViewingExisting ? (
              <Button
                label={t('invite.generateAnother')}
                accessibilityLabel={t('invite.generateAnotherA11y')}
                variant="outline"
                size="md"
                fullWidth
                onPress={() => {
                  setActiveInvitation(null);
                  setError(null);
                }}
              />
            ) : null}
          </>
        ) : inviteTab === 'qr' ? (
          <>
            {presets.map((preset) => {
              const isBusy = busyPresetId === preset.id;
              const isDisabled = busyPresetId !== null;

              return (
                <Card
                  key={preset.id}
                  variant="outlined"
                  disabled={isDisabled}
                  accessibilityLabel={t('invite.generateForA11y', { label: preset.label })}
                  onPress={() => {
                    void handleGenerate(preset);
                  }}
                  className="rounded-card p-3.5 disabled:opacity-60"
                >
                  <View className="flex-row items-center justify-between gap-3">
                    <View className="min-w-0 flex-1 flex-row items-start gap-3">
                      {renderPresetBadgeIcon(preset.id)}
                      <View className="min-w-0 flex-1">
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Text className="font-sans-medium text-[15px] leading-[20px] text-ink">
                            {preset.label}
                          </Text>
                          <Badge
                            label={preset.badge}
                            tone={preset.id === 'both' ? 'warning' : 'brand'}
                            className="px-2 py-0.5"
                            textClassName="text-[10px]"
                          />
                        </View>
                        <Text className="mt-1 font-sans text-[12px] leading-[17px] text-ink-muted">
                          {preset.description}
                        </Text>
                      </View>
                    </View>

                    <View className="min-w-[74px] items-center justify-center rounded-pill bg-brand-border px-3 py-1.5">
                      {isBusy ? (
                        <ActivityIndicator size="small" color={theme.brand.dark} />
                      ) : (
                        <Text className="font-sans-semibold text-[12px] text-brand-dark">
                          {t('invite.generate')}
                        </Text>
                      )}
                    </View>
                  </View>
                </Card>
              );
            })}

            {error ? (
              <View
                accessibilityRole="alert"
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
          </>
        ) : (
          <Card variant="muted" className="gap-4 p-5">
            <View className="items-center gap-2">
              <IconBadge
                size={48}
                tone="warning"
                icon={
                  <Mail size={22} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                }
              />
              <Badge label={t('profileSheet.comingSoon')} tone="warning" className="self-center" />
              <AppText
                variant="subtitle"
                tone="brandDark"
                accessibilityRole="header"
                className="text-center"
              >
                {t('invite.email.title')}
              </AppText>
              <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
                {t('invite.email.body')}
              </Text>
            </View>

            <View className="gap-1.5 opacity-60">
              <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                {t('profileSheet.email')}
              </Text>
              <View className="flex-row items-center gap-2.5 rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                <Mail size={16} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                <TextInput
                  editable={false}
                  placeholder={t('invite.email.placeholder')}
                  placeholderTextColor={theme.neutral.muted}
                  className="flex-1 py-0.5 font-sans text-[14px] text-ink-muted"
                />
              </View>
            </View>

            <Button
              label={t('invite.email.send')}
              variant="brand"
              size="md"
              fullWidth
              disabled
              leftIcon={
                <Send size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
            />
          </Card>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}

export function InviteMemberModal({ visible, ...rest }: Props) {
  if (!visible) {
    return null;
  }
  return (
    <InviteMemberModalContent
      key={`${rest.elderlyId}-${rest.initialInvitation?.id ?? 'create'}`}
      {...rest}
    />
  );
}
