import { Pressable, Text, View } from 'react-native';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { useApiHealth, type ConnectionState } from '@/hooks/useApiHealth';

const STATUS_STYLES: Record<ConnectionState, { badge: string; label: string; color: string }> = {
  idle: { badge: 'bg-slate-200', label: 'Sin comprobar', color: 'text-slate-600' },
  checking: { badge: 'bg-amber-100', label: 'Comprobando…', color: 'text-amber-700' },
  online: { badge: 'bg-emerald-100', label: 'Online', color: 'text-emerald-700' },
  offline: { badge: 'bg-rose-100', label: 'Offline', color: 'text-rose-700' },
};

const ROLE_LABELS: Record<Role, string> = {
  FAMILY_COORDINATOR: 'Coordinador familiar',
  CAREGIVER: 'Cuidador/a',
};

export default function FamilyCoordinatorHome() {
  const { user, logout } = useAuth();
  const { status, message, apiUrl, lastCheckedAt, check } = useApiHealth();
  const style = STATUS_STYLES[status];

  return (
    <View className="flex-1 items-center justify-center bg-slate-100 px-6">
      <Text className="text-3xl font-bold text-blue-600">Inicio: Coordinador</Text>
      <Text className="mt-2 text-center text-slate-500">
        Hola {user?.firstName} · {user ? ROLE_LABELS[user.role] : ''}
      </Text>

      <View className="mt-8 w-full max-w-sm rounded-2xl bg-white p-5">
        <Text className="text-sm font-semibold uppercase tracking-wide text-slate-400">Sesión</Text>
        <Text className="mt-2 text-base text-slate-800">{user?.email}</Text>
        <Text className="mt-1 text-xs text-slate-400" numberOfLines={1}>
          JWT activo · Bearer en cada request
        </Text>

        <Pressable
          className="mt-4 items-center rounded-xl border border-slate-200 py-3 active:bg-slate-50"
          onPress={() => {
            void logout();
          }}
        >
          <Text className="font-semibold text-slate-700">Cerrar sesión</Text>
        </Pressable>
      </View>

      <View className="mt-4 w-full max-w-sm rounded-2xl bg-white p-5">
        <Text className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Backend
        </Text>

        <View className={`mt-3 self-start rounded-full px-3 py-1 ${style.badge}`}>
          <Text className={`text-sm font-medium ${style.color}`}>{style.label}</Text>
        </View>

        <Text className="mt-3 text-base text-slate-700">{message}</Text>
        <Text className="mt-2 font-mono text-xs text-slate-400" numberOfLines={2}>
          {apiUrl}
        </Text>

        {lastCheckedAt ? (
          <Text className="mt-1 text-xs text-slate-400">
            Última comprobación: {lastCheckedAt.toLocaleTimeString()}
          </Text>
        ) : null}

        <Pressable
          className="mt-5 items-center rounded-xl bg-blue-600 py-3 active:bg-blue-700"
          disabled={status === 'checking'}
          onPress={() => {
            void check();
          }}
        >
          <Text className="font-semibold text-white">
            {status === 'checking' ? 'Comprobando…' : 'Reintentar conexión'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
