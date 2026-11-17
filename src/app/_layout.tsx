import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DatabaseProvider } from '@nozbe/watermelondb/react';
import { Slot, SplashScreen, useRouter, useSegments, type Href } from 'expo-router';
import { warmUpServer } from '@/api';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { NotificationResponseBridge } from '@/components/NotificationResponseBridge';
import { ActiveElderlyProvider } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { SyncProvider } from '@/sync/SyncProvider';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden in some environments
});

function RootNavigator() {
  const { isAuthenticated, isLoading, phase, screensHidden, user } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    void warmUpServer();
  }, []);

  useEffect(() => {
    if (isLoading || phase === 'closing') {
      return;
    }

    void SplashScreen.hideAsync();

    const rootSegment = segments[0] as string | undefined;
    const inAuthGroup = rootSegment === '(auth)';
    const inOnboardingGroup = rootSegment === '(onboarding)';
    const needsOnboarding = Boolean(user && !user.onboardingComplete);

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/login');
      return;
    }

    if (isAuthenticated && needsOnboarding && !inOnboardingGroup) {
      router.replace('/onboarding' as Href);
      return;
    }

    if (isAuthenticated && !needsOnboarding && (inAuthGroup || inOnboardingGroup)) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoading, phase, segments, router, user]);

  useEffect(() => {
    if (phase !== 'authenticated') screensHidden();
  }, [phase, screensHidden]);

  const rootSegment = segments[0] as string | undefined;
  const inAuthGroup = rootSegment === '(auth)';
  const inOnboardingGroup = rootSegment === '(onboarding)';
  const needsOnboarding = Boolean(user && !user.onboardingComplete);
  // Never unmount <Slot /> while redirecting: a brief empty `segments` array (common during
  // transitions) would tear down NavigationContainer mid-setState and crash onboarding presses
  // with "Couldn't find a navigation context".
  const redirecting =
    (!isAuthenticated && !inAuthGroup) ||
    (isAuthenticated && needsOnboarding && !inOnboardingGroup) ||
    (isAuthenticated && !needsOnboarding && (inAuthGroup || inOnboardingGroup));
  const showGate = isLoading || phase === 'closing' || redirecting;

  return (
    <View className="flex-1">
      <Slot />
      {showGate ? (
        <View className="absolute inset-0 z-50 items-center justify-center bg-slate-50">
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <DatabaseProvider database={database}>
      <AuthProvider>
        <SyncProvider>
          <ActiveElderlyProvider>
            <NotificationResponseBridge />
            <RootNavigator />
          </ActiveElderlyProvider>
        </SyncProvider>
      </AuthProvider>
    </DatabaseProvider>
  );
}
