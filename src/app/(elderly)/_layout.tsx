import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CalendarDays, LogOut, Pill } from 'lucide-react-native';
import { ActivityIndicator, Text, View } from 'react-native';
import { ElderlyAppHeader } from '@/components/ui/ElderlyAppHeader';
import { colors } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { OPERATIONAL_HOME_HREF } from '@/navigation/routes';

export default function ElderlyLayout() {
  const { isElderlyProfile, isLoading } = useCurrentElderlyPermissions();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Preparando tu espacio…</Text>
      </View>
    );
  }

  if (!isElderlyProfile) {
    return <Redirect href={OPERATIONAL_HOME_HREF} />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        initialRouteName="medication"
        screenOptions={{
          headerShown: true,
          header: () => <ElderlyAppHeader />,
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
            href: null,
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
          name="agenda"
          options={{
            title: 'Tareas y visitas',
            tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="session"
          options={{
            title: 'Cerrar sesión',
            tabBarIcon: ({ color, size }) => <LogOut color={color} size={size} />,
          }}
        />
      </Tabs>
    </>
  );
}
