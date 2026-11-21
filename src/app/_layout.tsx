import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DatabaseProvider } from '@nozbe/watermelondb/react';
import { Slot, SplashScreen, useRouter, useSegments, type Href } from 'expo-router';
import { warmUpServer } from '@/api';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { NotificationResponseBridge } from '@/components/NotificationResponseBridge';
import {
  ActiveElderlyProvider,
  useCurrentElderlyPermissions,
} from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { ELDERLY_HOME_HREF, OPERATIONAL_HOME_HREF } from '@/navigation/routes';
import { SyncProvider } from '@/sync/SyncProvider';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden in some environments
});

function RootNavigator() {
  const { isAuthenticated, isLoading, phase, screensHidden, user } = useAuth();
  const { isElderlyProfile, isLoading: membershipLoading } = useCurrentElderlyPermissions();
  const segments = useSegments();
  const router = useRouter();
  const isElderlyAccount = isElderlyProfile || user?.role === 'ELDERLY';

  useEffect(() => {
    void warmUpServer();
  }, []);

  useEffect(() => {
    if (isLoading || phase === 'closing' || membershipLoading) {
      return;
    }

    void SplashScreen.hideAsync();

    const rootSegment = segments[0] as string | undefined;
    const inAuthGroup = rootSegment === '(auth)';
    const inOnboardingGroup = rootSegment === '(onboarding)';
    const inElderlyGroup = rootSegment === '(elderly)';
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
      router.replace(isElderlyAccount ? ELDERLY_HOME_HREF : OPERATIONAL_HOME_HREF);
      return;
    }

    // Keep exclusive elderly accounts inside their shell; block operational deep links.
    if (isAuthenticated && !needsOnboarding && isElderlyAccount && !inElderlyGroup) {
      router.replace(ELDERLY_HOME_HREF);
      return;
    }

    if (isAuthenticated && !needsOnboarding && !isElderlyAccount && inElderlyGroup) {
      router.replace(OPERATIONAL_HOME_HREF);
    }
  }, [
    isAuthenticated,
    isLoading,
    membershipLoading,
    phase,
    segments,
    router,
    user,
    isElderlyAccount,
  ]);

  useEffect(() => {
    if (phase !== 'authenticated') screensHidden();
  }, [phase, screensHidden]);

  const rootSegment = segments[0] as string | undefined;
  const inAuthGroup = rootSegment === '(auth)';
  const inOnboardingGroup = rootSegment === '(onboarding)';
  const inElderlyGroup = rootSegment === '(elderly)';
  const needsOnboarding = Boolean(user && !user.onboardingComplete);
  // Never unmount <Slot /> while redirecting: a brief empty `segments` array (common during
  // transitions) would tear down NavigationContainer mid-setState and crash onboarding presses
  // with "Couldn't find a navigation context".
  const redirecting =
    (!isAuthenticated && !inAuthGroup) ||
    (isAuthenticated && needsOnboarding && !inOnboardingGroup) ||
    (isAuthenticated && !needsOnboarding && (inAuthGroup || inOnboardingGroup)) ||
    (isAuthenticated &&
      !needsOnboarding &&
      !membershipLoading &&
      isElderlyAccount &&
      !inElderlyGroup) ||
    (isAuthenticated &&
      !needsOnboarding &&
      !membershipLoading &&
      !isElderlyAccount &&
      inElderlyGroup);
  const showGate = isLoading || phase === 'closing' || membershipLoading || redirecting;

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
