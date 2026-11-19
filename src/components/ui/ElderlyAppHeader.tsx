import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthContext';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';

/** Compact header for the adult-mayor shell: brand, name and sync only. */
export function ElderlyAppHeader() {
  const { user } = useAuth();

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="border-b border-slate-200 bg-white">
      <View className="w-full max-w-3xl self-center px-5 py-2.5">
        <View className="flex-row items-center gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-teal-700">
            <View className="h-5 w-5 items-center justify-center rounded-full bg-teal-200">
              <View className="h-2.5 w-2.5 rounded-full bg-white" />
            </View>
          </View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-teal-800">easyCare</Text>
            <Text className="text-xs text-slate-500" numberOfLines={1}>
              {user?.firstName ? `${user.firstName} · Adulto mayor` : 'Adulto mayor'}
            </Text>
          </View>
          <SyncStatusBadge />
        </View>
      </View>
    </SafeAreaView>
  );
}
