import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { palette, radii } from '@/theme';

function getSlideOffset(): number {
  const windowHeight = Dimensions.get('window')?.height ?? 800;
  return Math.min(Math.max(windowHeight * 0.65, 360), 640);
}

type BottomSheetModalProps = {
  visible?: boolean;
  onClose: () => void;
  dismissDisabled?: boolean;
  dismissLabel?: string;
  backdropColor?: string;
  maxHeight?: DimensionValue;
  keyboardAvoiding?: boolean;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Reusable bottom-sheet modal with decoupled backdrop fade + sheet slide-up
 * animation and top/bottom safe-area protection (including Android navigation bars).
 */
export function BottomSheetModal({
  visible = true,
  onClose,
  dismissDisabled = false,
  dismissLabel: dismissLabelProp,
  backdropColor = 'rgba(0, 0, 0, 0.48)',
  maxHeight = '92%',
  keyboardAvoiding = true,
  sheetStyle,
  children,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  const dismissLabel = dismissLabelProp ?? t('actions.close');
  const [slideAnim] = useState(() => new Animated.Value(getSlideOffset()));

  useEffect(() => {
    const offset = getSlideOffset();
    if (!visible) {
      slideAnim.setValue(offset);
      return;
    }

    slideAnim.setValue(offset);
    const animation = Animated.timing(slideAnim, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();

    return () => {
      animation.stop();
    };
  }, [visible, slideAnim]);

  const handleRequestClose = () => {
    if (!dismissDisabled) {
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <KeyboardAvoidingView
        enabled={keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.container,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
          disabled={dismissDisabled}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: backdropColor }]}
        />

        <Animated.View
          style={[
            styles.sheet,
            {
              maxHeight,
              paddingBottom: Math.max(28, insets.bottom + 16),
              transform: [{ translateY: slideAnim }],
            },
            sheetStyle,
          ]}
        >
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: palette.neutral.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: 20,
    paddingTop: 16,
    elevation: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
});
