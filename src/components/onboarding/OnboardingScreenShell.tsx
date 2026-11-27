import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { palette } from '@/theme';

export type OnboardingScreenShellProps = {
  /** Sticky header (top bar, progress, hero). Stays outside the ScrollView. */
  header?: ReactNode;
  /** Scrollable body content. */
  children: ReactNode;
  /** Sticky footer actions (optional). */
  footer?: ReactNode;
  /** Whether to draw a subtle divider above the sticky footer. Defaults to true. */
  footerBordered?: boolean;
  /** Enable KeyboardAvoidingView (forms with inputs). */
  keyboardAvoiding?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
};

/**
 * Shared onboarding layout: pure white `bg-surface` canvas with sticky header,
 * scrollable body, and optional sticky footer.
 */
export function OnboardingScreenShell({
  header,
  children,
  footer,
  footerBordered = true,
  keyboardAvoiding = false,
  contentContainerStyle,
}: OnboardingScreenShellProps) {
  const body = (
    <>
      {header ? <View className="w-full max-w-lg self-center px-5 pt-2">{header}</View> : null}

      <ScrollView
        className="flex-1"
        contentContainerStyle={[{ flexGrow: 1, paddingBottom: 32 }, contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-lg flex-1 self-center px-5 pb-4 pt-2">{children}</View>
      </ScrollView>

      {footer ? (
        <View
          style={
            footerBordered
              ? { borderTopWidth: 1, borderTopColor: palette.neutral.border }
              : undefined
          }
          className="w-full max-w-lg self-center bg-surface px-5 pb-4 pt-3"
        >
          {footer}
        </View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom', 'left', 'right']}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 bg-surface"
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        <View className="flex-1 bg-surface">{body}</View>
      )}
    </SafeAreaView>
  );
}
