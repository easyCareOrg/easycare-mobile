import { useEffect } from 'react';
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
import { ELDERLY_HOME_HREF, OPERATIONAL_HOME_HREF } from '@/navigation/routes';
import { SyncProvider } from '@/sync/SyncProvider';
import { RoleThemeProvider } from '@/theme';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden in some environments
});

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { isAuthenticated, isLoading, message, phase, screensHidden, user } = useAuth();
  const { isElderlyProfile, isLoading: membershipLoading } = useCurrentElderlyPermissions();
  const { isReady: i18nReady } = useI18n();
  const segments = useSegments();
  const router = useRouter();
  const isElderlyAccount = isElderlyProfile || user?.role === 'ELDERLY';

  useEffect(() => {
    void warmUpServer();
  }, []);

  useEffect(() => {
    if (!fontsReady || !i18nReady || isLoading || phase === 'closing' || membershipLoading) {
      return;
    }

    void SplashScreen.hideAsync();

    const rootSegment = segments[0] as string | undefined;
    const inAuthGroup = rootSegment === '(auth)';
    const inOnboardingGroup = rootSegment === '(onboarding)';
    const inElderlyGroup = rootSegment === '(elderly)';
    const needsOnboarding = Boolean(user && !user.onboardingComplete);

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
    fontsReady,
    i18nReady,
    isAuthenticated,
    isLoading,
    membershipLoading,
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
  const showGate =
    !fontsReady ||
    !i18nReady ||
    isLoading ||
    phase === 'closing' ||
    membershipLoading ||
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
