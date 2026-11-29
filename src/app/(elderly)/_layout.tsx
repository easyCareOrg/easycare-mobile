import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CalendarDays, Pill } from 'lucide-react-native';
import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { AppText, FloatingTabBar, NavProfileIcon } from '@/components/ds';
import { ElderlyAppHeader } from '@/components/ui/ElderlyAppHeader';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { OPERATIONAL_HOME_HREF } from '@/navigation/routes';
import { iconStrokes, useRoleTheme } from '@/theme';

const ELDERLY_TAB_NAMES = new Set(['medication', 'agenda', 'session']);

export default function ElderlyLayout() {
  const { phase } = useAuth();
  const { isElderlyProfile, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();
  const { t } = useTranslation('elderly');

  if (phase !== 'authenticated' || isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body1" tone="muted">
          {t('layout.preparing')}
        </AppText>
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
        tabBar={(props) => (
          <FloatingTabBar {...props} visibleTabNames={ELDERLY_TAB_NAMES} showLabels />
        )}
        screenOptions={{
          headerShown: true,
          header: () => <ElderlyAppHeader />,
          sceneStyle: { backgroundColor: theme.neutral.surface },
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
            title: t('tabs.medication'),
            tabBarAccessibilityLabel: t('tabs.medicationA11y'),
            tabBarIcon: ({ color, size, focused }) => (
              <Pill
                color={color}
                size={size}
                strokeWidth={focused ? iconStrokes.active : iconStrokes.regular}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="agenda"
          options={{
            title: t('tabs.agenda'),
            tabBarAccessibilityLabel: t('tabs.agendaA11y'),
            tabBarIcon: ({ color, size, focused }) => (
              <CalendarDays
                color={color}
                size={size}
                strokeWidth={focused ? iconStrokes.active : iconStrokes.regular}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="session"
          options={{
            title: t('tabs.account'),
            tabBarAccessibilityLabel: t('tabs.accountA11y'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavProfileIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
      </Tabs>
    </>
  );
}
