import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRoleTheme } from '@/theme';

export default function AuthLayout() {
  const theme = useRoleTheme();

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        initialRouteName="welcome"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.neutral.surface },
        }}
      />
    </>
  );
}
