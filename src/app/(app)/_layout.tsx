import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Home, Calendar, Pill, BookOpen, User } from 'lucide-react-native';
import { AppHeader } from '@/components/ui/AppHeader';
import { colors } from '@/constants/theme';

export default function AppLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerShown: true,
          header: () => <AppHeader />,
          sceneStyle: { backgroundColor: colors.background },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Inicio',
            tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="activities"
          options={{
            title: 'Actividades',
            tabBarIcon: ({ color, size }) => <Calendar color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="medication"
          options={{
            title: 'Medicación',
            tabBarIcon: ({ color, size }) => <Pill color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="logbook"
          options={{
            title: 'Bitácora',
            tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Perfil',
            tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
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
            title: 'Calendarios',
            // Own compact header (safe area + elderly switcher) to match calendar mockups.
            headerShown: false,
          }}
        />
      </Tabs>
    </>
  );
}
