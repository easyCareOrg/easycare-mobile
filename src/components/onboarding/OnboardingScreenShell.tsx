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

export type OnboardingScreenShellProps = {
  /** Sticky header (top bar, progress, hero). Stays outside the ScrollView. */
  header: ReactNode;
  /** Scrollable body content. */
  children: ReactNode;
  /** Sticky footer actions (optional). */
  footer?: ReactNode;
  /** Enable KeyboardAvoidingView (forms with inputs). */
  keyboardAvoiding?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
};

/**
 * Shared onboarding layout: sticky header (+ optional footer), scrollable body.
 */
export function OnboardingScreenShell({
  header,
  children,
  footer,
  keyboardAvoiding = false,
  contentContainerStyle,
}: OnboardingScreenShellProps) {
  const body = (
    <>
      <View className="w-full max-w-lg self-center px-5 pt-4">{header}</View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-lg flex-1 self-center px-5 py-4">{children}</View>
      </ScrollView>

      {footer ? (
        <View className="w-full max-w-lg self-center border-t border-slate-200/80 bg-slate-50 px-5 pb-4 pt-3">
          {footer}
        </View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom', 'left', 'right']}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        <View className="flex-1">{body}</View>
      )}
    </SafeAreaView>
  );
}
