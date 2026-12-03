import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  SourceSerif4_400Regular,
  SourceSerif4_500Medium,
  SourceSerif4_500Medium_Italic,
  SourceSerif4_600SemiBold,
  SourceSerif4_700Bold,
} from '@expo-google-fonts/source-serif-4';
import { DatabaseProvider } from '@nozbe/watermelondb/react';
import { useFonts } from 'expo-font';
import { Slot, SplashScreen, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { warmUpServer } from '@/api';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { LogoutGuardHost } from '@/components/auth/LogoutGuardModal';
import { NotificationResponseBridge } from '@/components/NotificationResponseBridge';
import { BrandLoadingScreen } from '@/components/ui/BrandLoadingScreen';
import {
  ActiveElderlyProvider,
  useCurrentElderlyPermissions,
} from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { useI18n, I18nProvider } from '@/i18n';
import { ELDERLY_HOME_HREF, OPERATIONAL_HOME_HREF, SELECT_CIRCLE_HREF } from '@/navigation/routes';
import { SyncProvider, useSyncStatus } from '@/sync/SyncProvider';
import { RoleThemeProvider } from '@/theme';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden in some environments
});

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { isAuthenticated, isLoading, message, phase, screensHidden, user, signInCount } =
    useAuth();
  const {
    isElderlyProfile,
    isLoading: membershipLoading,
    availableElderlyIds,
    needsCircleSelection,
  } = useCurrentElderlyPermissions();
  const syncStatus = useSyncStatus();
  const { isReady: i18nReady } = useI18n();
  const segments = useSegments();
  const router = useRouter();
  const isElderlyAccount = isElderlyProfile || user?.role === 'ELDERLY';
  const [syncSettledForSignIn, setSyncSettledForSignIn] = useState(0);

  const needsOnboarding = Boolean(user && !user.onboardingComplete);
  const syncSettledByStatus =
    syncStatus.lastSyncedAt !== null ||
    syncStatus.status === 'error' ||
    syncStatus.connection === 'offline' ||
    syncStatus.connection === 'unavailable';
  const waitingForInitialCircleSync = Boolean(
    isAuthenticated &&
    !needsOnboarding &&
    !isElderlyAccount &&
    signInCount > 0 &&
    availableElderlyIds.length === 0 &&
    !syncSettledByStatus &&
    syncSettledForSignIn !== signInCount,
  );

  useEffect(() => {
    if (!waitingForInitialCircleSync) {
      return undefined;
    }
    const timeout = setTimeout(() => {
      setSyncSettledForSignIn(signInCount);
    }, 6_000);
    return () => clearTimeout(timeout);
  }, [waitingForInitialCircleSync, signInCount]);

  useEffect(() => {
    void warmUpServer();
  }, []);

  useEffect(() => {
    if (
      !fontsReady ||
      !i18nReady ||
      isLoading ||
      phase === 'closing' ||
      membershipLoading ||
      waitingForInitialCircleSync
    ) {
      return;
    }

    void SplashScreen.hideAsync();

    const rootSegment = segments[0] as string | undefined;
    const inAuthGroup = rootSegment === '(auth)';
    const inOnboardingGroup = rootSegment === '(onboarding)';
    const inElderlyGroup = rootSegment === '(elderly)';
    const inSelectCircle = rootSegment === 'select-circle';

    if (!isAuthenticated && !inAuthGroup) {
      const target =
        phase === 'reauthRequired' || Boolean(message) ? '/login' : ('/welcome' as Href);
      router.replace(target);
      return;
    }

    if (isAuthenticated && needsOnboarding && !inOnboardingGroup) {
      router.replace('/onboarding' as Href);
      return;
    }

    if (isAuthenticated && !needsOnboarding && (inAuthGroup || inOnboardingGroup)) {
      const target = isElderlyAccount
        ? ELDERLY_HOME_HREF
        : needsCircleSelection
          ? SELECT_CIRCLE_HREF
          : OPERATIONAL_HOME_HREF;
      router.replace(target);
      return;
    }

    // Keep exclusive elderly accounts inside their shell; block operational deep links.
    if (isAuthenticated && !needsOnboarding && isElderlyAccount && !inElderlyGroup) {
      router.replace(ELDERLY_HOME_HREF);
      return;
    }

    if (isAuthenticated && !needsOnboarding && !isElderlyAccount && inElderlyGroup) {
      router.replace(needsCircleSelection ? SELECT_CIRCLE_HREF : OPERATIONAL_HOME_HREF);
      return;
    }

    if (isAuthenticated && !needsOnboarding && !isElderlyAccount) {
      if (needsCircleSelection && !inSelectCircle) {
        router.replace(SELECT_CIRCLE_HREF);
        return;
      }
      if (!needsCircleSelection && inSelectCircle) {
        router.replace(OPERATIONAL_HOME_HREF);
      }
    }
  }, [
    fontsReady,
    i18nReady,
    isAuthenticated,
    isLoading,
    membershipLoading,
    waitingForInitialCircleSync,
    needsOnboarding,
    needsCircleSelection,
    message,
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
  const inSelectCircle = rootSegment === 'select-circle';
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
      !waitingForInitialCircleSync &&
      isElderlyAccount &&
      !inElderlyGroup) ||
    (isAuthenticated &&
      !needsOnboarding &&
      !membershipLoading &&
      !waitingForInitialCircleSync &&
      !isElderlyAccount &&
      (inElderlyGroup ||
        (needsCircleSelection && !inSelectCircle) ||
        (!needsCircleSelection && inSelectCircle)));
  const showGate =
    !fontsReady ||
    !i18nReady ||
    isLoading ||
    phase === 'closing' ||
    membershipLoading ||
    waitingForInitialCircleSync ||
    redirecting;

  return (
    <View className="flex-1 bg-surface">
      <StatusBar style="dark" />
      <Slot />
      <BrandLoadingScreen visible={showGate} fontsReady={fontsReady} />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SourceSerif4_400Regular,
    SourceSerif4_500Medium,
    SourceSerif4_500Medium_Italic,
    SourceSerif4_600SemiBold,
    SourceSerif4_700Bold,
  });
  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <I18nProvider>
      <DatabaseProvider database={database}>
        <AuthProvider>
          <SyncProvider>
            <ActiveElderlyProvider>
              <RoleThemeProvider>
                <NotificationResponseBridge />
                <RootNavigator fontsReady={fontsReady} />
                <LogoutGuardHost />
              </RoleThemeProvider>
            </ActiveElderlyProvider>
          </SyncProvider>
        </AuthProvider>
      </DatabaseProvider>
    </I18nProvider>
  );
}
