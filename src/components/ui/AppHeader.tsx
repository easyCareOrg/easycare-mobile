import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, Users } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { CareMembership } from '@/database/models';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { ElderlyContextSwitcherSheet } from './ElderlyContextSwitcherSheet';

/** Shared brand, account identity, global Elderly Context Switcher and sync access. */
export function AppHeader() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { roles, canCoordinate } = useCurrentElderlyPermissions();
  const { elderlies, activeElderly, activeElderlyId, setActiveElderlyId, rolesByElderlyId } =
    useAvailableElderlies();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const roleSubtitle =
    activeElderly && roles.length > 0 ? ` · ${CareMembership.formatRolesLabel(roles)}` : '';

  const activeFullName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;
  const activeInitials = activeElderly
    ? `${activeElderly.firstName.trim().charAt(0)}${activeElderly.lastName.trim().charAt(0)}`.toUpperCase() ||
      '?'
    : '?';

  const isOnCareCircle = pathname === '/care-circle';

  function openCareCircle() {
    if (!isOnCareCircle) {
      router.push('/care-circle');
    }
  }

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
            <Text className="text-lg font-bold text-teal-800">Kedeia</Text>
            <Text className="text-xs text-slate-500" numberOfLines={1}>
              {user?.firstName}
              {roleSubtitle}
            </Text>
          </View>
          <SyncStatusBadge />
        </View>

        {activeElderly && activeFullName ? (
          <View className="mt-2.5 flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Adulto mayor activo: ${activeFullName}. Pulsa para cambiar.`}
              onPress={() => setSwitcherOpen(true)}
              className="min-h-11 flex-1 flex-row items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 active:bg-slate-100"
            >
              <View className="h-7 w-7 items-center justify-center rounded-full bg-teal-700">
                <Text className="text-xs font-bold text-white">{activeInitials}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Círculo activo
                </Text>
                <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                  {activeFullName}
                </Text>
              </View>
              {elderlies.length > 1 ? (
                <View className="rounded-full bg-teal-100 px-2 py-0.5">
                  <Text className="text-[11px] font-bold text-teal-800">{elderlies.length}</Text>
                </View>
              ) : null}
              <ChevronDown size={18} color="#475569" />
            </Pressable>

            {canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gestionar miembros del círculo de cuidado"
                accessibilityState={{ selected: isOnCareCircle }}
                onPress={openCareCircle}
                className={`min-h-11 flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
                  isOnCareCircle
                    ? 'border-teal-700 bg-teal-700'
                    : 'border-teal-200 bg-teal-50 active:bg-teal-100'
                }`}
              >
                <Users size={16} color={isOnCareCircle ? '#ffffff' : '#0f766e'} />
                <Text
                  className={`text-xs font-bold ${isOnCareCircle ? 'text-white' : 'text-teal-800'}`}
                >
                  Equipo
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <ElderlyContextSwitcherSheet
        visible={switcherOpen}
        elderlies={elderlies}
        activeElderlyId={activeElderlyId}
        rolesByElderlyId={rolesByElderlyId}
        canManageActiveCircle={canCoordinate}
        onSelectElderly={setActiveElderlyId}
        onOpenCareCircle={openCareCircle}
        onClose={() => setSwitcherOpen(false)}
      />
    </SafeAreaView>
  );
}
