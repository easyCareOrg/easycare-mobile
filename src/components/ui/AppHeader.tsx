import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, ChevronDown, MessageCircle, Plus, Users } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { CareMembership } from '@/database/models';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareAlerts } from '@/hooks/useCareAlerts';
import { useFamilyChatUnreadCount } from '@/hooks/useFamilyChat';
import { ElderlyContextSwitcherSheet } from './ElderlyContextSwitcherSheet';
import { ElderlyFormModal } from './ElderlyFormModal';
import { JoinCircleModal } from './JoinCircleModal';

/** Shared brand, account identity, global Elderly Context Switcher and sync access. */
export function AppHeader() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { roles, canCoordinate } = useCurrentElderlyPermissions();
  const { elderlies, activeElderly, activeElderlyId, setActiveElderlyId, rolesByElderlyId } =
    useAvailableElderlies();
  const { items: careAlerts } = useCareAlerts();
  const chatUnreadCount = useFamilyChatUnreadCount(activeElderlyId, user?.userId ?? null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [addElderlyOpen, setAddElderlyOpen] = useState(false);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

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
  const isOnNotifications = pathname === '/notifications';
  const isOnFamilyChat = pathname === '/family-chat';
  const unreadCount = useMemo(
    () => careAlerts.reduce((count, item) => count + (item.isRead ? 0 : 1), 0),
    [careAlerts],
  );
  const unreadBadgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);
  const chatUnreadBadgeLabel = chatUnreadCount > 9 ? '9+' : String(chatUnreadCount);

  function openCareCircle() {
    if (!isOnCareCircle) {
      router.push('/care-circle');
    }
  }

  function openNotifications() {
    if (!isOnNotifications) {
      router.push('/notifications');
    }
  }

  function openFamilyChat() {
    if (!isOnFamilyChat) {
      router.push('/family-chat');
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
            <Text className="text-lg font-bold text-teal-800">easyCare</Text>
            <Text className="text-xs text-slate-500" numberOfLines={1}>
              {user?.firstName}
              {roleSubtitle}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            {activeElderly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  chatUnreadCount > 0
                    ? `Chat familiar, ${chatUnreadCount} sin leer`
                    : 'Chat familiar'
                }
                accessibilityState={{ selected: isOnFamilyChat }}
                onPress={openFamilyChat}
                className={`relative h-10 w-10 items-center justify-center rounded-xl border ${
                  isOnFamilyChat
                    ? 'border-teal-700 bg-teal-700'
                    : 'border-slate-200 bg-slate-50 active:bg-slate-100'
                }`}
              >
                <MessageCircle size={18} color={isOnFamilyChat ? '#ffffff' : '#0f766e'} />
                {chatUnreadCount > 0 ? (
                  <View className="absolute -right-1 -top-1 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1">
                    <Text className="text-[10px] font-bold leading-4 text-white">
                      {chatUnreadBadgeLabel}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : null}
            {canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'
                }
                accessibilityState={{ selected: isOnNotifications }}
                onPress={openNotifications}
                className={`relative h-10 w-10 items-center justify-center rounded-xl border ${
                  isOnNotifications
                    ? 'border-teal-700 bg-teal-700'
                    : 'border-slate-200 bg-slate-50 active:bg-slate-100'
                }`}
              >
                <Bell size={18} color={isOnNotifications ? '#ffffff' : '#0f766e'} />
                {unreadCount > 0 ? (
                  <View className="absolute -right-1 -top-1 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1">
                    <Text className="text-[10px] font-bold leading-4 text-white">
                      {unreadBadgeLabel}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : null}
            <SyncStatusBadge />
          </View>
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
        ) : (
          <View className="mt-2.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Vincular o añadir persona mayor"
              onPress={() => setSwitcherOpen(true)}
              className="min-h-10 flex-row items-center justify-between rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 active:bg-teal-100"
            >
              <View className="flex-row items-center gap-2">
                <Plus size={16} color="#0f766e" />
                <Text className="text-xs font-bold text-teal-900">
                  Añadir persona mayor o unirse a un círculo
                </Text>
              </View>
              <ChevronDown size={16} color="#0f766e" />
            </Pressable>
          </View>
        )}
      </View>

      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ElderlyContextSwitcherSheet
        visible={switcherOpen}
        elderlies={elderlies}
        activeElderlyId={activeElderlyId}
        rolesByElderlyId={rolesByElderlyId}
        canManageActiveCircle={Boolean(activeElderly && canCoordinate)}
        canOpenFamilyChat={Boolean(activeElderly)}
        onSelectElderly={setActiveElderlyId}
        onOpenCareCircle={openCareCircle}
        onOpenFamilyChat={openFamilyChat}
        onAddElderly={() => setAddElderlyOpen(true)}
        onJoinCircle={() => setJoinCircleOpen(true)}
        onClose={() => setSwitcherOpen(false)}
      />

      <ElderlyFormModal
        visible={addElderlyOpen}
        mode="create"
        onSaved={() => setToast('Nuevo círculo de cuidado creado.')}
        onClose={() => setAddElderlyOpen(false)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(`Te has unido al círculo de ${res.elderlyFirstName}.`)}
        onClose={() => setJoinCircleOpen(false)}
      />
    </SafeAreaView>
  );
}
