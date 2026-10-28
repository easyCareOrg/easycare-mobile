import { Tabs } from 'expo-router';
import { Home, Calendar, Users, BookOpen, User } from 'lucide-react-native';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SyncStatusBanner } from '@/components/SyncStatusBanner';

export default function AppLayout() {
  return (
    <View className="flex-1">
      <SafeAreaView edges={['top']} className="bg-slate-100">
        <SyncStatusBanner />
      </SafeAreaView>
      <Tabs
        screenOptions={{
          headerShown: true,
          headerStatusBarHeight: 0,
          tabBarActiveTintColor: '#2563eb',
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
            tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="logbook"
          options={{
            headerShown: false,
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
      </Tabs>
    </View>
  );
}
