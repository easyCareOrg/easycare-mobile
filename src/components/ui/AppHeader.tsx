import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, ChevronDown, MessageCircle, Plus } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '@/auth/AuthContext';
import { BrandLogo, SuccessToast } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareAlerts } from '@/hooks/useCareAlerts';
import { useFamilyChatUnreadCount } from '@/hooks/useFamilyChat';
import { iconStrokes, palette, useRoleTheme } from '@/theme';
import { ElderlyContextSwitcherSheet } from './ElderlyContextSwitcherSheet';
import { ElderlyFormModal } from './ElderlyFormModal';
import { JoinCircleModal } from './JoinCircleModal';
import { CareCircleIcon } from './NavIcons';

// TODO(header-ab-test): mantener solo la variante elegida por diseño y eliminar el selector temporal
export type AppHeaderVariant = 'compact' | 'centered-brand' | 'brand-actions-top';

export const DEFAULT_APP_HEADER_VARIANT: AppHeaderVariant = 'compact';

const HEADER_VARIANT_ORDER: readonly AppHeaderVariant[] = [
  'compact',
  'centered-brand',
  'brand-actions-top',
];

const HEADER_VARIANT_LABEL_KEYS = {
  compact: 'header.variants.compact',
  'centered-brand': 'header.variants.centeredBrand',
  'brand-actions-top': 'header.variants.brandActionsTop',
} as const satisfies Record<AppHeaderVariant, string>;

type AppHeaderProps = {
  variant?: AppHeaderVariant;
};

/**
 * Global operational header with 3 selectable layout variants for design review:
 * - `compact`: 1 row (care circle pill left + actions right, current Figma layout).
 * - `centered-brand`: Row 1 centered BrandLogo + easyCare, Row 2 care circle pill + actions.
 * - `brand-actions-top`: Row 1 BrandLogo + easyCare left + actions right, Row 2 care circle pill.
 */
export function AppHeader({ variant }: AppHeaderProps) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const theme = useRoleTheme();
  const { t } = useTranslation('home');
  const { canCoordinate, canCaregive } = useCurrentElderlyPermissions();
  const { elderlies, activeElderly, activeElderlyId, setActiveElderlyId, rolesByElderlyId } =
    useAvailableElderlies();
  const { items: careAlerts } = useCareAlerts();
  const chatUnreadCount = useFamilyChatUnreadCount(activeElderlyId, user?.userId ?? null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [addElderlyOpen, setAddElderlyOpen] = useState(false);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [previewVariant, setPreviewVariant] = useState<AppHeaderVariant>(
    variant ?? DEFAULT_APP_HEADER_VARIANT,
  );
  const dismissToast = useCallback(() => setToast(null), []);

  const activeVariant = variant ?? previewVariant;
  const hasDualRoles = canCoordinate && canCaregive;

  const activeFullName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;

  const isOnCareCircle = pathname === '/care-circle';
  const isOnNotifications = pathname === '/notifications';
  const isOnFamilyChat = pathname === '/family-chat';

  const unreadCount = useMemo(
    () => careAlerts.reduce((count, item) => count + (item.isRead ? 0 : 1), 0),
    [careAlerts],
  );
  const unreadBadgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);
  const chatUnreadBadgeLabel = chatUnreadCount > 9 ? '9+' : String(chatUnreadCount);

  function openCareCircle() {
    if (!isOnCareCircle) {
      router.push('/care-circle');
    }
  }

  function openNotifications() {
    if (!isOnNotifications) {
      router.push('/notifications');
    }
  }

  function openFamilyChat() {
    if (!isOnFamilyChat) {
      router.push('/family-chat');
    }
  }

  // TODO(header-ab-test): mantener pulsación larga solo mientras se prueban las 3 propuestas
  const cycleHeaderVariant = useCallback(() => {
    if (variant) {
      return;
    }
    setPreviewVariant((current) => {
      const nextIndex = (HEADER_VARIANT_ORDER.indexOf(current) + 1) % HEADER_VARIANT_ORDER.length;
      const nextVariant = HEADER_VARIANT_ORDER[nextIndex];
      setToast(t(HEADER_VARIANT_LABEL_KEYS[nextVariant]));
      return nextVariant;
    });
  }, [t, variant]);

  const brandIdentity = (
    <View className="flex-row items-center gap-2">
      <BrandLogo size={24} variant="mark" />
      <Text className="font-serif-semibold text-[18px] leading-[22px] text-ink">easyCare</Text>
    </View>
  );

  const renderCirclePill = (fullWidthRow = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        activeFullName
          ? t('header.activeElderlyA11y', { name: activeFullName })
          : t('header.linkOrAddElderlyA11y')
      }
      onPress={() => setSwitcherOpen(true)}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      className={[
        'relative min-h-[38px] flex-row items-center gap-2 overflow-hidden rounded-pill bg-brand-soft px-3 py-1.5',
        fullWidthRow ? 'self-center max-w-full' : 'min-w-0 max-w-full shrink',
      ].join(' ')}
    >
      {/* TODO(dual-role-gradient): provisional, revisar estilo final para usuarios con rol combinado */}
      {hasDualRoles ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="dualRolePillGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor={palette.coordinator.soft} />
                <Stop offset="100%" stopColor={palette.caregiver.soft} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#dualRolePillGrad)" />
          </Svg>
        </View>
      ) : null}

      {activeFullName ? (
        <CareCircleIcon
          size={18}
          color={theme.variant === 'caregiver' ? theme.brand.primary : theme.brand.dark}
        />
      ) : (
        <Plus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
      )}

      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        textBreakStrategy="simple"
        className="shrink font-serif-medium text-[14px] leading-[18px] text-ink"
      >
        {Platform.OS === 'android'
          ? `${activeFullName ?? t('header.addCircle')} `
          : (activeFullName ?? t('header.addCircle'))}
      </Text>

      {elderlies.length > 1 ? (
        <View className="rounded-full bg-brand-border/70 px-1.5 py-0.5">
          <Text className="font-sans-semibold text-[10px] leading-3 text-brand-dark">
            {elderlies.length}
          </Text>
        </View>
      ) : null}

      <ChevronDown size={15} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
    </Pressable>
  );

  const actionIcons = (
    <View className="shrink-0 flex-row items-center gap-2">
      {activeElderly ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            chatUnreadCount > 0
              ? t('header.familyChatUnreadA11y', { count: chatUnreadCount })
              : t('header.familyChatA11y')
          }
          accessibilityState={{ selected: isOnFamilyChat }}
          hitSlop={6}
          onPress={openFamilyChat}
          className={`relative h-8 w-8 items-center justify-center rounded-full active:opacity-80 ${
            isOnFamilyChat ? 'bg-brand-dark' : 'bg-brand-soft'
          }`}
        >
          <MessageCircle
            size={17}
            color={isOnFamilyChat ? theme.brand.onPrimary : theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
          {chatUnreadCount > 0 ? (
            <View className="absolute -right-1 -top-1 min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1">
              <Text
                textBreakStrategy="simple"
                className="text-center font-sans-bold text-[10px] leading-4 text-white"
              >
                {chatUnreadBadgeLabel}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {canCoordinate ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            unreadCount > 0
              ? t('header.notificationsUnreadA11y', { count: unreadCount })
              : t('header.notificationsA11y')
          }
          accessibilityState={{ selected: isOnNotifications }}
          hitSlop={6}
          onPress={openNotifications}
          className={`relative h-8 w-8 items-center justify-center rounded-full active:opacity-80 ${
            isOnNotifications ? 'bg-brand-dark' : 'bg-accent-yellow-soft'
          }`}
        >
          <Bell
            size={17}
            color={isOnNotifications ? theme.brand.onPrimary : theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
          {unreadCount > 0 ? (
            <View className="absolute -right-1 -top-1 min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1">
              <Text
                textBreakStrategy="simple"
                className="text-center font-sans-bold text-[10px] leading-4 text-white"
              >
                {unreadBadgeLabel}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <SyncStatusBadge />
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="bg-surface ">
      <Pressable
        onLongPress={cycleHeaderVariant}
        delayLongPress={450}
        className="w-full max-w-3xl self-center px-5 pb-2.5 pt-2"
      >
        {activeVariant === 'compact' ? (
          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1 flex-row items-center">{renderCirclePill(false)}</View>
            {actionIcons}
          </View>
        ) : activeVariant === 'centered-brand' ? (
          <View className="gap-2.5">
            <View className="items-center justify-center">{brandIdentity}</View>
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1 flex-row items-center">
                {renderCirclePill(false)}
              </View>
              {actionIcons}
            </View>
          </View>
        ) : (
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between gap-3">
              {brandIdentity}
              {actionIcons}
            </View>
            <View className="flex-row items-center justify-center">{renderCirclePill(true)}</View>
          </View>
        )}
      </Pressable>

      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ElderlyContextSwitcherSheet
        visible={switcherOpen}
        elderlies={elderlies}
        activeElderlyId={activeElderlyId}
        rolesByElderlyId={rolesByElderlyId}
        canManageActiveCircle={Boolean(activeElderly && canCoordinate)}
        canOpenFamilyChat={Boolean(activeElderly)}
        onSelectElderly={setActiveElderlyId}
        onOpenCareCircle={openCareCircle}
        onOpenFamilyChat={openFamilyChat}
        onAddElderly={() => setAddElderlyOpen(true)}
        onJoinCircle={() => setJoinCircleOpen(true)}
        onClose={() => setSwitcherOpen(false)}
      />

      <ElderlyFormModal
        visible={addElderlyOpen}
        mode="create"
        onSaved={() => setToast(t('toasts.circleCreated'))}
        onClose={() => setAddElderlyOpen(false)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(t('toasts.joinedCircle', { name: res.elderlyFirstName }))}
        onClose={() => setJoinCircleOpen(false)}
      />
    </SafeAreaView>
  );
}
