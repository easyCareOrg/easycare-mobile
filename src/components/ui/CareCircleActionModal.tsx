import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { ui } from '@/constants/theme';

export type CareCircleModalTone = 'teal' | 'violet' | 'amber' | 'danger';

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

function toneStyles(tone: CareCircleModalTone) {
  switch (tone) {
    case 'violet':
      return {
        iconBg: 'bg-purple-100',
        iconColor: '#7e22ce',
        badgeBg: 'border-purple-200 bg-purple-50',
        badgeText: 'text-purple-900',
        confirmBtn: 'bg-purple-700 active:bg-purple-800',
      };
    case 'amber':
      return {
        iconBg: 'bg-amber-100',
        iconColor: '#b45309',
        badgeBg: 'border-amber-200 bg-amber-50',
        badgeText: 'text-amber-900',
        confirmBtn: 'bg-amber-600 active:bg-amber-700',
      };
    case 'danger':
      return {
        iconBg: 'bg-rose-100',
        iconColor: '#dc2626',
        badgeBg: 'border-rose-200 bg-rose-50',
        badgeText: 'text-rose-900',
        confirmBtn: 'bg-red-600 active:bg-red-700',
      };
    case 'teal':
    default:
      return {
        iconBg: 'bg-teal-100',
        iconColor: '#0f766e',
        badgeBg: 'border-teal-200 bg-teal-50',
        badgeText: 'text-teal-900',
        confirmBtn: 'bg-teal-700 active:bg-teal-800',
      };
  }
}

function renderIcon(icon: CareCircleModalIcon, color: string) {
  switch (icon) {
    case 'role':
      return <ShieldCheck size={22} color={color} />;
    case 'suspend':
      return <PauseCircle size={22} color={color} />;
    case 'reactivate':
      return <RotateCcw size={22} color={color} />;
    case 'revoke':
      return <UserMinus size={22} color={color} />;
    case 'error':
      return <ShieldAlert size={22} color={color} />;
    case 'warning':
    default:
      return <AlertTriangle size={22} color={color} />;
  }
}

export function CareCircleActionModal({ modal, isSubmitting, onClose, onConfirm }: Props) {
  if (!modal) {
    return null;
  }

  const palette = toneStyles(modal.tone);

  const handleDismiss = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleDismiss}>
      <View
        className="flex-1 items-center justify-center px-5"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)' }}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Cerrar ventana"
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
            className="w-full rounded-3xl bg-white p-5 shadow-xl"
          >
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-3">
                <View
                  className={`h-11 w-11 items-center justify-center rounded-2xl ${palette.iconBg}`}
                >
                  {renderIcon(modal.icon, palette.iconColor)}
                </View>
                <Text
                  accessibilityRole="header"
                  className="flex-1 text-lg font-bold text-slate-900"
                >
                  {modal.title}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                disabled={isSubmitting}
                onPress={handleDismiss}
                className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200 disabled:opacity-50"
              >
                <X size={18} color="#475569" />
              </Pressable>
            </View>

            <Text
              accessibilityLiveRegion="polite"
              className="mt-4 text-base leading-6 text-slate-700"
            >
              {modal.description}
            </Text>

            {modal.detailBadge ? (
              <View className={`mt-3.5 rounded-xl border px-3.5 py-2.5 ${palette.badgeBg}`}>
                <Text className={`text-sm font-semibold ${palette.badgeText}`}>
                  {modal.detailBadge}
                </Text>
              </View>
            ) : null}

            {modal.mode === 'notice' ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleDismiss}
                className={`mt-5 min-h-12 flex-row items-center justify-center rounded-xl px-4 py-3 ${palette.confirmBtn}`}
              >
                <Text className={ui.buttonText}>{modal.confirmLabel}</Text>
              </Pressable>
            ) : (
              <View className="mt-5 flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  onPress={handleDismiss}
                  className={`flex-1 ${ui.secondaryButton}`}
                >
                  <Text className="text-base font-semibold text-slate-700">
                    {modal.cancelLabel ?? 'Cancelar'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  onPress={onConfirm}
                  className={`min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-4 py-3 disabled:opacity-50 ${palette.confirmBtn}`}
                >
                  {isSubmitting ? <ActivityIndicator size="small" color="#ffffff" /> : null}
                  <Text className={ui.buttonText}>{modal.confirmLabel}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
