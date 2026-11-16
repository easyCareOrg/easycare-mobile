import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Bell, CheckCheck, Circle, WifiOff } from 'lucide-react-native';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { setAlertRead, setAlertsRead } from '@/database/repositories/alertReadStates';
import { useCareAlerts } from '@/hooks/useCareAlerts';
import { useSyncStatus } from '@/sync/SyncProvider';

type FilterKey = 'all' | 'unread';

function formatDateTime(value: Date): string {
  return value.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function priorityStyles(priority: string) {
  if (priority === 'CRITICAL') {
    return { badge: 'bg-rose-100', text: 'text-rose-800', label: 'Crítica' };
  }
  return { badge: 'bg-amber-100', text: 'text-amber-900', label: 'Advertencia' };
}

export default function NotificationsScreen() {
  const { alertId } = useLocalSearchParams<{ alertId?: string }>();
  const deepLinkAlertId = typeof alertId === 'string' && alertId.length > 0 ? alertId : null;
  const { items, isLoading, hasScope } = useCareAlerts();
  const sync = useSyncStatus();
  const [expandedId, setExpandedId] = useState<string | null>(deepLinkAlertId);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [prevDeepLinkAlertId, setPrevDeepLinkAlertId] = useState(deepLinkAlertId);

  // Adjust local UI when the deep-link param changes (avoid setState-in-effect).
  if (deepLinkAlertId !== prevDeepLinkAlertId) {
    setPrevDeepLinkAlertId(deepLinkAlertId);
    if (deepLinkAlertId) {
      setExpandedId(deepLinkAlertId);
      setFilter('all');
    }
  }

  useEffect(() => {
    if (!deepLinkAlertId) {
      return;
    }
    void setAlertRead(deepLinkAlertId, true);
  }, [deepLinkAlertId]);

  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const unreadItems = useMemo(() => items.filter((item) => !item.isRead), [items]);
  const unreadCount = unreadItems.length;
  const visibleItems = useMemo(
    () => (filter === 'unread' ? unreadItems : items),
    [filter, items, unreadItems],
  );

  const statusLine = useMemo(() => {
    if (offline) {
      if (sync.lastSyncedAt == null) {
        return 'Aún no hay datos descargados. Conéctate a Internet para sincronizar';
      }
      return 'Sin conexión · Mostrando los datos guardados';
    }
    if (sync.lastSyncedAt == null) {
      return 'Aún no hay datos descargados. Conéctate a Internet para sincronizar';
    }
    return `Última sincronización: ${formatDateTime(new Date(sync.lastSyncedAt))}`;
  }, [offline, sync.lastSyncedAt]);

  const subtitle = useMemo(() => {
    if (items.length === 0) {
      return 'Supervisión por excepción';
    }
    if (unreadCount === 0) {
      return `${items.length} notificaciones · Todas leídas`;
    }
    return `${items.length} notificaciones · ${unreadCount} sin leer`;
  }, [items.length, unreadCount]);

  const markAllRead = useCallback(async () => {
    if (unreadItems.length === 0 || markingAll) {
      return;
    }
    setMarkingAll(true);
    try {
      await setAlertsRead(
        unreadItems.map((item) => item.alert.id),
        true,
      );
    } finally {
      setMarkingAll(false);
    }
  }, [markingAll, unreadItems]);

  const noDataYet = !hasScope || (sync.lastSyncedAt == null && items.length === 0);

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title="Notificaciones"
          subtitle={subtitle}
          action={
            unreadCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Marcar todas como leídas"
                disabled={markingAll}
                onPress={() => {
                  void markAllRead();
                }}
                className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 active:bg-teal-100 disabled:opacity-60"
              >
                {markingAll ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <CheckCheck size={16} color="#0f766e" />
                )}
                <Text className="text-xs font-bold text-teal-800">Marcar todas</Text>
              </Pressable>
            ) : null
          }
        />

        <View className="mb-3 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          {offline ? <WifiOff size={16} color="#64748b" /> : <Bell size={16} color="#0f766e" />}
          <Text className="flex-1 text-sm text-slate-600">{statusLine}</Text>
        </View>

        {items.length > 0 ? (
          <View className="mb-4 flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filter === 'all' }}
              onPress={() => setFilter('all')}
              className={`min-h-10 flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                filter === 'all'
                  ? 'border-teal-700 bg-teal-700'
                  : 'border-slate-200 bg-white active:bg-slate-50'
              }`}
            >
              <Text
                className={`text-sm font-bold ${filter === 'all' ? 'text-white' : 'text-slate-700'}`}
              >
                Todas ({items.length})
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filter === 'unread' }}
              onPress={() => setFilter('unread')}
              className={`min-h-10 flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                filter === 'unread'
                  ? 'border-teal-700 bg-teal-700'
                  : 'border-slate-200 bg-white active:bg-slate-50'
              }`}
            >
              <Text
                className={`text-sm font-bold ${
                  filter === 'unread' ? 'text-white' : 'text-slate-700'
                }`}
              >
                No leídas ({unreadCount})
              </Text>
            </Pressable>
          </View>
        ) : null}

        {isLoading ? (
          <Text className="text-base text-slate-500">Cargando notificaciones...</Text>
        ) : noDataYet ? (
          <Text className="rounded-xl bg-slate-100 px-4 py-5 text-base leading-6 text-slate-600">
            Aún no hay datos descargados. Conéctate a Internet para sincronizar
          </Text>
        ) : items.length === 0 ? (
          <View className="items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-8">
            <Bell size={28} color="#94a3b8" />
            <Text className="text-base font-bold text-slate-800">Sin notificaciones</Text>
            <Text className="text-center text-sm leading-5 text-slate-500">
              Cuando haya alertas de supervisión aparecerán aquí.
            </Text>
          </View>
        ) : visibleItems.length === 0 ? (
          <View className="items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-8">
            <CheckCheck size={28} color="#0f766e" />
            <Text className="text-base font-bold text-slate-800">Todo al día</Text>
            <Text className="text-center text-sm leading-5 text-slate-500">
              No tienes notificaciones sin leer.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setFilter('all')}
              className="mt-1 rounded-lg px-2 py-1 active:opacity-70"
            >
              <Text className="text-sm font-bold text-teal-800">Ver todas</Text>
            </Pressable>
          </View>
        ) : (
          <View className="gap-3">
            {visibleItems.map(({ alert, isRead }) => {
              const style = priorityStyles(alert.priority);
              const expanded = expandedId === alert.id;

              const openOrToggle = () => {
                setExpandedId(expanded ? null : alert.id);
                if (!isRead) {
                  void setAlertRead(alert.id, true);
                }
              };

              const toggleRead = () => {
                void setAlertRead(alert.id, !isRead).catch((err) => {
                  console.warn('[notifications] Failed to toggle read state', alert.id, err);
                });
              };

              return (
                <View
                  key={alert.id}
                  className={`rounded-2xl border px-4 py-3 ${
                    isRead ? 'border-slate-200 bg-white' : 'border-teal-200 bg-teal-50'
                  }`}
                >
                  <View className="flex-row items-start gap-2">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={expanded ? 'Cerrar detalle' : 'Ver detalle'}
                      onPress={openOrToggle}
                      className="min-w-0 flex-1 active:opacity-80"
                    >
                      <View className="flex-row flex-wrap items-center gap-2">
                        {!isRead ? <View className="h-2 w-2 rounded-full bg-teal-600" /> : null}
                        <View className={`rounded-full px-2.5 py-1 ${style.badge}`}>
                          <Text className={`text-xs font-bold ${style.text}`}>{style.label}</Text>
                        </View>
                        <Text className="text-xs font-medium text-slate-400">
                          {formatDateTime(alert.eventAt)}
                        </Text>
                      </View>
                      <Text className="mt-2 text-base font-bold text-slate-900">{alert.title}</Text>
                      <Text
                        className="mt-1 text-sm leading-5 text-slate-600"
                        numberOfLines={expanded ? undefined : 2}
                      >
                        {alert.body || 'No indicado'}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isRead ? 'Marcar como no leída' : 'Marcar como leída'}
                      hitSlop={8}
                      onPress={toggleRead}
                      className="h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white active:bg-slate-50"
                    >
                      {isRead ? (
                        <CheckCheck size={16} color="#0f766e" />
                      ) : (
                        <Circle size={16} color="#0f766e" />
                      )}
                    </Pressable>
                  </View>

                  {expanded ? (
                    <View className="mt-3 gap-1 border-t border-slate-100 pt-3">
                      <Text className="text-sm text-slate-600">
                        Motivo: {alert.reason?.trim() || 'No indicado'}
                      </Text>
                      <Text className="text-sm text-slate-600">
                        Cuidador: {alert.caregiverDisplayName?.trim() || 'No indicado'}
                      </Text>
                      <Text className="text-sm text-slate-600">
                        Hora del suceso: {formatDateTime(alert.eventAt)}
                      </Text>
                      <Text className="text-sm text-slate-600">
                        Hora de recepción: {formatDateTime(alert.receivedAt)}
                      </Text>
                      {alert.connectivityUncertain ? (
                        <Text className="mt-1 text-sm font-semibold text-amber-800">
                          Posible falta de conexión en el domicilio
                        </Text>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={isRead ? 'Marcar como no leída' : 'Marcar como leída'}
                        onPress={toggleRead}
                        className="mt-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 active:bg-slate-50"
                      >
                        <Text className="text-xs font-semibold text-slate-700">
                          {isRead ? 'Marcar como no leída' : 'Marcar como leída'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
