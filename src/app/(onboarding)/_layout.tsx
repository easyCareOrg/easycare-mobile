import { Stack } from 'expo-router';
import { OnboardingWizardProvider } from '@/context/OnboardingWizardContext';

export default function OnboardingLayout() {
  return (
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
  );
}
