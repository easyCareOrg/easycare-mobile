import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bell, Globe, Info, KeyRound, LogOut, Trash2, User } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AccessibilityCircleIcon,
  ActionRowCard,
  AppText,
  Badge,
  CareCircleIcon,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  SuccessToast,
} from '@/components/ds';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import {
  formatProfileRolesLabel,
  getProfileCircleActions,
  getUserFullName,
  getUserInitials,
  type ProfilePlaceholderKey,
} from '@/domain/profile';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useI18n } from '@/i18n';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import {
  DeleteAccountConfirmSheet,
  LanguagePreferenceSheet,
  MyProfileSheet,
  ProfilePlaceholderSheet,
} from './ProfileModals';

export default function ProfileScreen() {
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const activeContext = useOptionalActiveElderly();
  const { activeElderly } = useAvailableElderlies();
  const theme = useRoleTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('profile');
  const { language, languages } = useI18n();

  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [placeholderKey, setPlaceholderKey] = useState<ProfilePlaceholderKey | null>(null);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const contextualRoles = activeContext?.roles ?? [];
  const canCoordinate = activeContext?.canCoordinate ?? user?.role === 'FAMILY_COORDINATOR';
  const canCaregive = activeContext?.canCaregive ?? user?.role === 'CAREGIVER';
  const isDualRole = canCoordinate && canCaregive;

  const fullName = getUserFullName(user);
  const initials = getUserInitials(user);
  const roleLabel = formatProfileRolesLabel(contextualRoles, user?.role);
  const circleActions = getProfileCircleActions({ canCoordinate, canCaregive });
  const activeElderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;
  const busy = isLoggingOut || isDeletingAccount;

  const avatarContent = user ? (
    <Text className="font-serif-semibold text-[26px] leading-[32px] text-brand-dark">
      {initials}
    </Text>
  ) : (
    <User size={28} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
  );

  return (
    <View className="flex-1 bg-surface">
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <MyProfileSheet
        visible={profileSheetOpen}
        user={user}
        roleLabel={roleLabel}
        activeElderlyName={activeElderlyName}
        isDualRole={isDualRole}
        onClose={() => setProfileSheetOpen(false)}
      />

      <ProfilePlaceholderSheet
        placeholderKey={placeholderKey}
        isDualRole={isDualRole}
        onClose={() => setPlaceholderKey(null)}
      />

      <LanguagePreferenceSheet
        visible={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(t('toasts.joinedCircle', { name: res.elderlyFirstName }))}
        onClose={() => setJoinCircleOpen(false)}
      />

      <DeleteAccountConfirmSheet
        visible={deleteConfirmOpen}
        isDeleting={isDeletingAccount}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          void deleteAccount({ skipConfirm: true }).finally(() => {
            setDeleteConfirmOpen(false);
          });
        }}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <AppText variant="title" tone="brandDark" accessibilityRole="header">
          {t('screen.title')}
        </AppText>

        {/* Centered user identity block from Figma Perfil 4 + active role pill */}
        <View className="items-center gap-2">
          {isDualRole ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{
                width: 76,
                height: 76,
                borderWidth: 1.5,
                borderColor: palette.coordinator.border,
              }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>{avatarContent}</View>
            </DualRoleGradientSurface>
          ) : (
            <View
              style={{ width: 76, height: 76, borderRadius: 38 }}
              className="items-center justify-center border-[1.5px] border-brand-border bg-brand-soft"
            >
              {avatarContent}
            </View>
          )}

          <View className="mt-1 items-center gap-1">
            <Text className="text-center font-sans-medium text-[18px] leading-[24px] text-ink">
              {fullName}
            </Text>
            {user?.email ? (
              <Text
                selectable
                className="text-center font-sans-medium text-[12px] leading-[16px] text-ink-muted"
              >
                {user.email}
              </Text>
            ) : null}
          </View>

          {isDualRole ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.pill}
              className="mt-1 px-3.5 py-1"
              style={{ borderWidth: 1, borderColor: palette.coordinator.border }}
            >
              <Text
                style={{ position: 'relative', zIndex: 1 }}
                className="font-sans-medium text-[12px] leading-[16px] text-brand-dark"
              >
                {roleLabel}
              </Text>
            </DualRoleGradientSurface>
          ) : (
            <Badge label={roleLabel} tone="brand" className="mt-1 self-center" />
          )}
        </View>

        {/* Ajustes generales */}
        <View className="gap-3.5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('sections.general')}
          </AppText>

          <View className="gap-3.5">
            <ActionRowCard
              label={t('rows.myProfile')}
              leadingIcon={
                <User size={iconSizes.sm} color={theme.brand.dark} strokeWidth={iconStrokes.thin} />
              }
              onPress={() => setProfileSheetOpen(true)}
            />

            <ActionRowCard
              label={t('language.rowLabel')}
              leadingIcon={
                <Globe
                  size={iconSizes.sm}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.thin}
                />
              }
              trailing={
                <Text className="font-sans-medium text-[13px] leading-[18px] text-ink-muted">
                  {languages[language].nativeName}
                </Text>
              }
              onPress={() => setLanguageSheetOpen(true)}
            />

            <ActionRowCard
              label={t('rows.notifications')}
              leadingIcon={
                <Bell size={iconSizes.sm} color={theme.brand.dark} strokeWidth={iconStrokes.thin} />
              }
              onPress={() => setPlaceholderKey('notifications')}
            />

            <ActionRowCard
              label={t('rows.accessibility')}
              leadingIcon={<AccessibilityCircleIcon size={iconSizes.sm} color={theme.brand.dark} />}
              onPress={() => setPlaceholderKey('accessibility')}
            />

            <ActionRowCard
              label={t('rows.faq')}
              leadingIcon={
                <Info size={iconSizes.sm} color={theme.brand.dark} strokeWidth={iconStrokes.thin} />
              }
              onPress={() => setPlaceholderKey('faq')}
            />
          </View>
        </View>

        {/* Gestión de círculo (additive by role) */}
        <View className="gap-3.5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('sections.circle')}
          </AppText>

          <View className="gap-2.5">
            {circleActions.includes('care-circle') ? (
              <ActionRowCard
                label={t('rows.careCircle')}
                leadingIcon={<CareCircleIcon size={iconSizes.sm} color={theme.brand.dark} />}
                onPress={() => router.push('/care-circle' as Href)}
              />
            ) : null}

            {circleActions.includes('join-circle') ? (
              <ActionRowCard
                label={t('rows.joinCircle')}
                leadingIcon={
                  <KeyRound
                    size={iconSizes.sm}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.thin}
                  />
                }
                onPress={() => setJoinCircleOpen(true)}
              />
            ) : null}
          </View>
        </View>

        {/* Zona de peligro (homogeneous row sizing with the rest of Profile) */}
        <View className="gap-3.5">
          <AppText variant="subtitle" tone="danger" accessibilityRole="header">
            {t('sections.danger')}
          </AppText>

          <View className="gap-2.5">
            <ActionRowCard
              label={isLoggingOut ? t('rows.loggingOut') : t('rows.logout')}
              accessibilityLabel={t('rows.logout')}
              disabled={busy}
              leadingIcon={
                isLoggingOut ? (
                  <ActivityIndicator size="small" color={theme.neutral.ink} />
                ) : (
                  <LogOut
                    size={iconSizes.sm}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.thin}
                  />
                )
              }
              onPress={() => void logout()}
            />

            <ActionRowCard
              tone="danger"
              label={
                isDeletingAccount ? t('deleteAccount.deleting') : t('rows.deleteAccountTesting')
              }
              accessibilityLabel={t('rows.deleteAccount')}
              disabled={busy}
              leadingIcon={
                isDeletingAccount ? (
                  <ActivityIndicator size="small" color={theme.status.danger} />
                ) : (
                  <Trash2
                    size={iconSizes.sm}
                    color={theme.status.danger}
                    strokeWidth={iconStrokes.thin}
                  />
                )
              }
              onPress={() => setDeleteConfirmOpen(true)}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
