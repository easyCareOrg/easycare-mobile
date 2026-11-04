import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DatabaseProvider } from '@nozbe/watermelondb/react';
import { Slot, SplashScreen, useRouter, useSegments } from 'expo-router';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { ActiveElderlyProvider } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { SyncProvider } from '@/sync/SyncProvider';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash may already be hidden in some environments
});

function RootNavigator() {
  const { isAuthenticated, isLoading, phase, screensHidden } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || phase === 'closing') {
      return;
    }

    void SplashScreen.hideAsync();

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/login');
      return;
    }

    if (isAuthenticated && inAuthGroup) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoading, phase, segments, router]);

  useEffect(() => {
    if (phase !== 'authenticated') screensHidden();
  }, [phase, screensHidden]);

  if (
    isLoading ||
    phase === 'closing' ||
    (!isAuthenticated && segments[0] !== '(auth)') ||
    (isAuthenticated && segments[0] === '(auth)')
  ) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f766e" />
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <DatabaseProvider database={database}>
      <AuthProvider>
        <SyncProvider>
          <ActiveElderlyProvider>
            <RootNavigator />
          </ActiveElderlyProvider>
        </SyncProvider>
      </AuthProvider>
    </DatabaseProvider>
  );
}
