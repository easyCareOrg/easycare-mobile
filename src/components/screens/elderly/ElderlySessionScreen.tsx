import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Bell, Globe, Info, LogOut, User } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AccessibilityCircleIcon,
  ActionRowCard,
  AppText,
  Badge,
  FLOATING_TAB_BAR_CLEARANCE,
} from '@/components/ds';
import {
  LanguagePreferenceSheet,
  MyProfileSheet,
  ProfilePlaceholderSheet,
} from '@/components/screens/profile/ProfileModals';
import { getUserFullName, getUserInitials, type ProfilePlaceholderKey } from '@/domain/profile';
import { useI18n } from '@/i18n';
import { iconStrokes, useRoleTheme } from '@/theme';

/** Account screen for the adult-mayor shell, matching ProfileScreen layout with senior-scale controls. */
export default function ElderlySessionScreen() {
  const { user, logout, isLoggingOut } = useAuth();
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['profile', 'elderly']);
  const { language, languages } = useI18n();

  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [placeholderKey, setPlaceholderKey] = useState<ProfilePlaceholderKey | null>(null);

  const fullName = getUserFullName(user);
  const initials = getUserInitials(user);

  const avatarContent = user ? (
    <Text className="font-serif-semibold text-[28px] leading-[34px] text-brand-dark">
      {initials}
    </Text>
  ) : (
    <User size={30} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
  );

  return (
    <View className="flex-1 bg-surface">
      <MyProfileSheet
        visible={profileSheetOpen}
        user={user}
        roleLabel={t('roles.elderly')}
        activeElderlyName={null}
        isDualRole={false}
        onClose={() => setProfileSheetOpen(false)}
      />

      <ProfilePlaceholderSheet
        placeholderKey={placeholderKey}
        isDualRole={false}
        onClose={() => setPlaceholderKey(null)}
      />

      <LanguagePreferenceSheet
        visible={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <AppText variant="title" tone="brandDark" accessibilityRole="header">
          {t('elderly:session.title')}
        </AppText>

        {/* Centered user identity block matching ProfileScreen with senior legibility */}
        <View className="items-center gap-2">
          <View
            style={{ width: 84, height: 84, borderRadius: 42 }}
            className="items-center justify-center border-[1.5px] border-brand-border bg-brand-soft"
          >
            {avatarContent}
          </View>

          <View className="mt-1 items-center gap-1">
            <Text className="text-center font-serif-semibold text-[22px] leading-[28px] text-ink">
              {fullName}
            </Text>
            {user?.email ? (
              <Text
                selectable
                className="text-center font-sans text-[16px] leading-[22px] text-ink-muted"
              >
                {user.email}
              </Text>
            ) : null}
          </View>

          <Badge
            label={t('roles.elderly')}
            tone="brand"
            className="mt-1 self-center"
            textClassName="font-sans-semibold text-[14px]"
          />
        </View>

        {/* Ajustes generales */}
        <View className="gap-3.5">
          <AppText
            variant="subtitle"
            tone="brandDark"
            accessibilityRole="header"
            className="text-[20px] leading-[26px]"
          >
            {t('sections.general')}
          </AppText>

          <View className="gap-3">
            <ActionRowCard
              label={t('rows.myProfile')}
              className="min-h-14 py-3"
              textClassName="text-[16px] leading-[22px]"
              leadingIcon={
                <User size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => setProfileSheetOpen(true)}
            />

            <ActionRowCard
              label={t('language.rowLabel')}
              className="min-h-14 py-3"
              textClassName="text-[16px] leading-[22px]"
              leadingIcon={
                <Globe size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              trailing={
                <Text className="font-sans-medium text-[14px] leading-[20px] text-ink-muted">
                  {languages[language].nativeName}
                </Text>
              }
              onPress={() => setLanguageSheetOpen(true)}
            />

            <ActionRowCard
              label={t('rows.notifications')}
              className="min-h-14 py-3"
              textClassName="text-[16px] leading-[22px]"
              leadingIcon={
                <Bell size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => setPlaceholderKey('notifications')}
            />

            <ActionRowCard
              label={t('rows.accessibility')}
              className="min-h-14 py-3"
              textClassName="text-[16px] leading-[22px]"
              leadingIcon={<AccessibilityCircleIcon size={20} color={theme.brand.dark} />}
              onPress={() => setPlaceholderKey('accessibility')}
            />

            <ActionRowCard
              label={t('elderly:session.helpFaq')}
              className="min-h-14 py-3"
              textClassName="text-[16px] leading-[22px]"
              leadingIcon={
                <Info size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => setPlaceholderKey('faq')}
            />
          </View>
        </View>

        {/* Sesión */}
        <View className="gap-3.5">
          <AppText
            variant="subtitle"
            tone="danger"
            accessibilityRole="header"
            className="text-[20px] leading-[26px]"
          >
            {t('elderly:session.sessionSection')}
          </AppText>

          <ActionRowCard
            tone="danger"
            label={isLoggingOut ? t('rows.loggingOut') : t('rows.logout')}
            accessibilityLabel={t('rows.logout')}
            disabled={isLoggingOut}
            className="min-h-14 py-3"
            textClassName="font-sans-semibold text-[16px] leading-[22px]"
            leadingIcon={
              isLoggingOut ? (
                <ActivityIndicator size="small" color={theme.status.danger} />
              ) : (
                <LogOut size={20} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
              )
            }
            onPress={() => void logout()}
          />
        </View>
      </ScrollView>
    </View>
  );
}
