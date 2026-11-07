import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthContext';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';

/** Shared brand, account identity and sync access on every authenticated screen. */
export function AppHeader() {
  const { user } = useAuth();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="border-b border-slate-200 bg-white">
      <View className="w-full max-w-3xl self-center flex-row items-center gap-3 px-5 py-3">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-teal-700">
          <View className="h-5 w-5 items-center justify-center rounded-full bg-teal-200">
            <View className="h-2.5 w-2.5 rounded-full bg-white" />
          </View>
        </View>
        <View className="flex-1">
          <Text className="text-lg font-bold text-teal-800">Kedeia</Text>
          <Text className="text-xs text-slate-500" numberOfLines={1}>
            {user?.firstName}
            {user?.role === 'FAMILY_COORDINATOR'
              ? ' · Coordinador familiar'
              : user?.role === 'CAREGIVER'
                ? ' · Cuidador/a'
                : ''}
          </Text>
        </View>
        <SyncStatusBadge />
      </View>
    </SafeAreaView>
  );
}
