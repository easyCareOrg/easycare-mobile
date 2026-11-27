import { Stack, useSegments } from 'expo-router';
import { OnboardingWizardProvider } from '@/context/OnboardingWizardContext';
import { resolveOnboardingThemeVariant, RoleThemeProvider } from '@/theme';

export default function OnboardingLayout() {
  const segments = useSegments();
  const screenSegment =
    segments[0] === '(onboarding)' ? (segments[1] as string | undefined) : undefined;
  const onboardingVariant = resolveOnboardingThemeVariant(screenSegment);

  return (
    <RoleThemeProvider overrideVariant={onboardingVariant}>
      <OnboardingWizardProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="elderly-basic" />
          <Stack.Screen name="elderly-medical" />
          <Stack.Screen name="my-role" />
          <Stack.Screen name="invite-circle" />
          <Stack.Screen name="join-circle" />
          <Stack.Screen name="waiting-room" />
        </Stack>
      </OnboardingWizardProvider>
    </RoleThemeProvider>
  );
}
