import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CloudCheck, CloudUpload, RefreshCw, WifiOff } from 'lucide-react-native';
import { useSyncStatus } from '@/sync/SyncProvider';

export function SyncStatusBanner() {
  const { connection, status, pendingCount, lastSyncedAt, error, retry } = useSyncStatus();
  const busy = status === 'syncing';
  const pending =
    pendingCount === null
      ? 'Comprobando datos locales'
      : pendingCount > 0
        ? `${pendingCount} ${pendingCount === 1 ? 'cambio pendiente' : 'cambios pendientes'} · Guardado en el dispositivo`
        : 'Sin cambios locales pendientes';

  let title = 'Comprobando conexión';
  let detail = pending;
  let color = '#475569';
  let backgroundColor = '#f1f5f9';
  let Icon = CloudUpload;

  if (status === 'error' && pendingCount === null) {
    title = 'No se pudo comprobar el estado local';
    detail = error ?? pending;
    color = '#9f1239';
    backgroundColor = '#fff1f2';
  } else if (connection === 'offline') {
    title = 'Sin conexión';
    color = '#9f1239';
    backgroundColor = '#fff1f2';
    Icon = WifiOff;
  } else if (connection === 'unavailable') {
    title = 'Sin conexión con el servidor';
    detail = `${pending}. Reintentaremos automáticamente.`;
    color = '#92400e';
    backgroundColor = '#fffbeb';
    Icon = WifiOff;
  } else if (status === 'error') {
    title = 'Sincronización pendiente';
    detail = error ?? pending;
    color = '#92400e';
    backgroundColor = '#fffbeb';
  } else if (busy) {
    title = connection === 'online' ? 'Online · Sincronizando' : 'Comprobando conexión';
    color = '#1d4ed8';
    backgroundColor = '#eff6ff';
  } else if (connection === 'online' && status === 'synced' && pendingCount === 0) {
    title = 'Online · Sincronizado';
    detail = lastSyncedAt
      ? `Última sincronización: ${new Date(lastSyncedAt).toLocaleTimeString()}`
      : pending;
    color = '#047857';
    backgroundColor = '#ecfdf5';
    Icon = CloudCheck;
  } else if (connection === 'online') {
    title = 'Online · Cambios pendientes';
    color = '#92400e';
    backgroundColor = '#fffbeb';
  }

  return (
    <View
      className="flex-row items-center gap-3 border-b border-slate-200 px-4 py-2"
      style={{ backgroundColor }}
      accessibilityLiveRegion="polite"
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : <Icon size={20} color={color} />}
      <View className="flex-1">
        <Text className="text-sm font-semibold" style={{ color }}>
          {title}
        </Text>
        <Text className="mt-0.5 text-xs text-slate-600">{detail}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reintentar sincronización"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        className="min-h-11 min-w-11 items-center justify-center rounded-full active:bg-slate-200 disabled:opacity-40"
        onPress={() => void retry()}
      >
        <RefreshCw size={20} color={color} />
      </Pressable>
    </View>
  );
}
