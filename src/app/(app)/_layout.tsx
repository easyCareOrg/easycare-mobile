import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { FloatingTabBar } from '@/components/ds';
import { AppHeader } from '@/components/ui/AppHeader';
import {
  NavCalendarIcon,
  NavHealthIcon,
  NavHomeIcon,
  NavLogbookIcon,
  NavProfileIcon,
} from '@/components/ui/NavIcons';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { ELDERLY_HOME_HREF } from '@/navigation/routes';
import { useRoleTheme } from '@/theme';

export default function AppLayout() {
  const { phase } = useAuth();
  const { isElderlyProfile, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();

  if (phase !== 'authenticated' || isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <Text className="font-sans text-base text-ink-muted">Cargando…</Text>
      </View>
    );
  }

  if (isElderlyProfile) {
    return <Redirect href={ELDERLY_HOME_HREF} />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: true,
          header: () => <AppHeader />,
          sceneStyle: { backgroundColor: theme.neutral.surface },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Inicio',
            tabBarIcon: ({ color, size, focused }) => (
              <NavHomeIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="activities"
          options={{
            title: 'Actividades',
            tabBarIcon: ({ color, size, focused }) => (
              <NavCalendarIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="medication"
          options={{
            title: 'Salud',
            tabBarIcon: ({ color, size, focused }) => (
              <NavHealthIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="logbook"
          options={{
            title: 'Bitácora',
            tabBarIcon: ({ color, size, focused }) => (
              <NavLogbookIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Perfil',
            tabBarIcon: ({ color, size, focused }) => (
              <NavProfileIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="care-circle"
          options={{
            href: null,
            title: 'Círculo de cuidado',
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            href: null,
            title: 'Notificaciones',
          }}
        />
        <Tabs.Screen
          name="family-chat"
          options={{
            href: null,
            title: 'Chat familiar',
          }}
        />
        <Tabs.Screen
          name="emergency-card"
          options={{
            href: null,
            title: 'Ficha de emergencia',
          }}
        />
        <Tabs.Screen
          name="handover-detail"
          options={{
            href: null,
            title: 'Traspaso',
          }}
        />
        <Tabs.Screen
          name="prescription-scan-detail"
          options={{
            href: null,
            title: 'Escaneo de receta',
          }}
        />
        <Tabs.Screen
          name="weekly-report"
          options={{
            href: null,
            title: 'Informes semanales',
          }}
        />
        <Tabs.Screen
          name="shifts"
          options={{
            href: null,
            title: 'Visitas y turnos',
          }}
        />
      </Tabs>
    </>
  );
}
