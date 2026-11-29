import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  PauseCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  X,
} from 'lucide-react-native';
import { vars } from 'nativewind';
import { AppText, Button } from '@/components/ds';
import { iconStrokes, palette, useRoleTheme, type RoleTheme } from '@/theme';

export type CareCircleModalTone = 'brand' | 'coordinator' | 'caregiver' | 'warning' | 'danger';

export type CareCircleModalIcon =
  'role' | 'warning' | 'suspend' | 'reactivate' | 'revoke' | 'error';

export type CareCircleModalConfig = {
  mode: 'confirm' | 'notice';
  tone: CareCircleModalTone;
  icon: CareCircleModalIcon;
  title: string;
  description: string;
  detailBadge?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm?: () => Promise<void> | void;
};

type Props = {
  modal: CareCircleModalConfig | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

function resolveToneStyles(tone: CareCircleModalTone, theme: RoleTheme) {
  if (tone === 'danger') {
    return {
      iconBg: palette.status.dangerSoft,
      iconColor: palette.status.danger,
      badgeBg: palette.status.dangerSoft,
      badgeBorder: palette.status.dangerBorder,
      badgeText: palette.status.danger,
      confirmVariant: 'danger' as const,
      confirmStyle: undefined,
    };
  }
  if (tone === 'warning') {
    return {
      iconBg: palette.accent.yellowSoft,
      iconColor: palette.neutral.ink,
      badgeBg: palette.accent.yellowSoft,
      badgeBorder: palette.accent.yellow,
      badgeText: palette.neutral.ink,
      confirmVariant: 'accent' as const,
      confirmStyle: undefined,
    };
  }
  if (tone === 'coordinator') {
    return {
      iconBg: palette.coordinator.soft,
      iconColor: palette.coordinator.dark,
      badgeBg: palette.coordinator.soft,
      badgeBorder: palette.coordinator.border,
      badgeText: palette.coordinator.dark,
      confirmVariant: 'primary' as const,
      confirmStyle: { backgroundColor: palette.coordinator.dark },
    };
  }
  if (tone === 'caregiver') {
    return {
      iconBg: palette.caregiver.soft,
      iconColor: palette.caregiver.dark,
      badgeBg: palette.caregiver.soft,
      badgeBorder: palette.caregiver.border,
      badgeText: palette.caregiver.dark,
      confirmVariant: 'primary' as const,
      confirmStyle: { backgroundColor: palette.caregiver.dark },
    };
  }

  return {
    iconBg: theme.brand.soft,
    iconColor: theme.brand.dark,
    badgeBg: theme.brand.soft,
    badgeBorder: theme.brand.border,
    badgeText: theme.brand.dark,
    confirmVariant: 'primary' as const,
    confirmStyle: undefined,
  };
}

function renderIcon(icon: CareCircleModalIcon, color: string) {
  switch (icon) {
    case 'role':
      return <ShieldCheck size={22} color={color} strokeWidth={iconStrokes.regular} />;
    case 'suspend':
      return <PauseCircle size={22} color={color} strokeWidth={iconStrokes.regular} />;
    case 'reactivate':
      return <RotateCcw size={22} color={color} strokeWidth={iconStrokes.regular} />;
    case 'revoke':
      return <UserMinus size={22} color={color} strokeWidth={iconStrokes.regular} />;
    case 'error':
      return <ShieldAlert size={22} color={color} strokeWidth={iconStrokes.regular} />;
    case 'warning':
    default:
      return <AlertTriangle size={22} color={color} strokeWidth={iconStrokes.regular} />;
  }
}

export function CareCircleActionModal({ modal, isSubmitting, onClose, onConfirm }: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['careCircle', 'common']);
  const cssVarsStyle = useMemo(() => vars(theme.cssVariables), [theme]);

  if (!modal) {
    return null;
  }

  const toneStyle = resolveToneStyles(modal.tone, theme);

  const handleDismiss = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View
        className="flex-1 items-center justify-center px-5"
        style={[{ backgroundColor: 'rgba(0, 0, 0, 0.48)' }, cssVarsStyle]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={t('modals.closeWindow')}
          onPress={handleDismiss}
        />

        <SafeAreaView
          edges={['top', 'bottom']}
          className="w-full max-w-md"
          pointerEvents="box-none"
        >
          <View
            accessibilityViewIsModal
            onAccessibilityEscape={handleDismiss}
            className="w-full rounded-sheet bg-surface p-5 shadow-xl"
          >
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-3">
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: toneStyle.iconBg,
                  }}
                  className="items-center justify-center"
                >
                  {renderIcon(modal.icon, toneStyle.iconColor)}
                </View>
                <AppText
                  variant="subtitle"
                  tone={modal.tone === 'danger' ? 'danger' : 'brandDark'}
                  accessibilityRole="header"
                  className="flex-1"
                >
                  {modal.title}
                </AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common:actions.close')}
                disabled={isSubmitting}
                onPress={handleDismiss}
                className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
              >
                <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
              </Pressable>
            </View>

            <Text
              accessibilityLiveRegion="polite"
              className="mt-4 font-sans text-[14px] leading-[21px] text-ink"
            >
              {modal.description}
            </Text>

            {modal.detailBadge ? (
              <View
                style={{
                  backgroundColor: toneStyle.badgeBg,
                  borderColor: toneStyle.badgeBorder,
                  borderWidth: 1,
                }}
                className="mt-3.5 rounded-compact px-3.5 py-2.5"
              >
                <Text
                  style={{ color: toneStyle.badgeText }}
                  className="font-sans-medium text-[13px] leading-[18px]"
                >
                  {modal.detailBadge}
                </Text>
              </View>
            ) : null}

            {modal.mode === 'notice' ? (
              <View className="mt-5">
                <Button
                  label={modal.confirmLabel}
                  variant={toneStyle.confirmVariant}
                  style={toneStyle.confirmStyle}
                  size="md"
                  fullWidth
                  onPress={handleDismiss}
                />
              </View>
            ) : (
              <View className="mt-5 flex-row gap-2.5">
                <View className="flex-1">
                  <Button
                    label={modal.cancelLabel ?? t('common:actions.cancel')}
                    variant="outline"
                    size="md"
                    fullWidth
                    disabled={isSubmitting}
                    onPress={handleDismiss}
                  />
                </View>

                <View className="flex-1">
                  <Button
                    label={modal.confirmLabel}
                    variant={toneStyle.confirmVariant}
                    style={toneStyle.confirmStyle}
                    size="md"
                    fullWidth
                    loading={isSubmitting}
                    disabled={isSubmitting}
                    onPress={onConfirm}
                  />
                </View>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
