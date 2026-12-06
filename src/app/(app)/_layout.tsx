import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { FloatingTabBar } from '@/components/ds';
import { OverdueTimeEntryModal } from '@/components/timeEntries/OverdueTimeEntryModal';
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
  const { t } = useTranslation(['home', 'common']);

  if (phase !== 'authenticated' || isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <Text className="font-sans text-base text-ink-muted">{t('common:status.loading')}</Text>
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
            title: t('shell.tabs.home'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavHomeIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="activities"
          options={{
            title: t('shell.tabs.activities'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavCalendarIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="medication"
          options={{
            title: t('shell.tabs.health'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavHealthIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="logbook"
          options={{
            title: t('shell.tabs.logbook'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavLogbookIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t('shell.tabs.profile'),
            tabBarIcon: ({ color, size, focused }) => (
              <NavProfileIcon color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="care-circle"
          options={{
            href: null,
            title: t('shell.titles.careCircle'),
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            href: null,
            title: t('shell.titles.notifications'),
          }}
        />
        <Tabs.Screen
          name="family-chat"
          options={{
            href: null,
            title: t('shell.titles.familyChat'),
          }}
        />
        <Tabs.Screen
          name="emergency-card"
          options={{
            href: null,
            title: t('shell.titles.emergencyCard'),
          }}
        />
        <Tabs.Screen
          name="handover-detail"
          options={{
            href: null,
            title: t('shell.titles.handoverDetail'),
          }}
        />
        <Tabs.Screen
          name="prescription-scan-detail"
          options={{
            href: null,
            title: t('shell.titles.prescriptionScan'),
          }}
        />
        <Tabs.Screen
          name="weekly-report"
          options={{
            href: null,
            title: t('shell.titles.weeklyReport'),
          }}
        />
        <Tabs.Screen
          name="shifts"
          options={{
            href: null,
            title: t('shell.titles.shifts'),
          }}
        />
        <Tabs.Screen
          name="pantry"
          options={{
            href: null,
            title: t('shell.titles.pantry'),
          }}
        />
        <Tabs.Screen
          name="clock-in"
          options={{
            href: null,
            title: t('shell.titles.clockIn'),
          }}
        />
        <Tabs.Screen
          name="care-hours"
          options={{
            href: null,
            title: t('shell.titles.careHours'),
          }}
        />
      </Tabs>
      <OverdueTimeEntryModal />
    </>
  );
}
