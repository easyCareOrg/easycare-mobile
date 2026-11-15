import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CloudOff, RefreshCw, Wifi, X } from 'lucide-react-native';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { useColdStartStatus } from '@/hooks/useColdStartStatus';
import { useSyncStatus } from '@/sync/SyncProvider';
import { getSyncPresentation } from '@/sync/statusPresentation';

const PALETTES = {
  connected: { color: '#047857', backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  offline: { color: '#e11d48', backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  unavailable: { color: '#e11d48', backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  pending: { color: '#b45309', backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  error: { color: '#b45309', backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  syncing: { color: '#1d4ed8', backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  checking: { color: '#475569', backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
};

export function SyncStatusBadge({ variant = 'full' }: { variant?: 'full' | 'compact' }) {
  const state = useSyncStatus();
  const coldStart = useColdStartStatus();
  const presentation = getSyncPresentation(state);
  const palette = PALETTES[presentation.kind];
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const compact = variant === 'compact' || width < 360 || fontScale > 1.25;
  const spinning = presentation.kind === 'checking' || presentation.kind === 'syncing';
  const wakingServer = coldStart.isWakingUp && spinning;
  const badgeLabel = wakingServer ? 'Despertando…' : presentation.label;
  const serverLabel = wakingServer
    ? `Iniciando tras inactividad (${coldStart.elapsedSeconds}s)…`
    : presentation.serverLabel;
  const disconnected = presentation.kind === 'offline' || presentation.kind === 'unavailable';
  const Icon = disconnected ? CloudOff : Wifi;
  const showCount =
    state.pendingCount !== null &&
    state.pendingCount > 0 &&
    (compact || disconnected || presentation.kind === 'error');

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Estado: ${badgeLabel}. ${presentation.pendingLabel}. Mostrar detalles.`}
        accessibilityHint="Abre el estado de conexión y sincronización"
        accessibilityState={{ expanded: detailsOpen }}
        accessibilityLiveRegion="polite"
        className="min-h-11 min-w-11 items-center justify-center py-1.5"
        style={{ minHeight: 44, minWidth: 44, maxWidth: compact ? 100 : 190 }}
        onPress={() => setDetailsOpen(true)}
      >
        <View
          className="min-h-8 flex-row items-center gap-1.5 rounded-full border px-2.5 py-1"
          style={{
            backgroundColor: palette.backgroundColor,
            borderColor: palette.borderColor,
            minHeight: 32,
            maxWidth: '100%',
          }}
        >
          <View
            className="items-center justify-center rounded-full"
            style={{ width: 12, height: 12, backgroundColor: `${palette.color}20` }}
          >
            <View
              className="rounded-full"
              style={{ width: 6, height: 6, backgroundColor: palette.color }}
            />
          </View>
          {spinning ? (
            <ActivityIndicator size="small" color={palette.color} />
          ) : (
            <Icon size={16} color={palette.color} strokeWidth={1.8} />
          )}
          {!compact && (
            <Text
              className="shrink text-[13px] font-semibold"
              style={{ color: palette.color }}
              numberOfLines={1}
            >
              {badgeLabel}
            </Text>
          )}
          {showCount && (
            <Text
              className="rounded-full px-1 text-xs font-bold"
              style={{ color: palette.color, backgroundColor: `${palette.color}15` }}
            >
              {state.pendingCount !== null && state.pendingCount > 99 ? '99+' : state.pendingCount}
            </Text>
          )}
        </View>
      </Pressable>
      <Modal
        visible={detailsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailsOpen(false)}
      >
        <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Cerrar detalles de sincronización"
            onPress={() => setDetailsOpen(false)}
          />
          <SafeAreaView
            edges={['bottom', 'left', 'right']}
            className="rounded-t-3xl bg-white"
            style={{ maxHeight: '85%' }}
            accessibilityViewIsModal
            onAccessibilityEscape={() => setDetailsOpen(false)}
          >
            <View className="flex-row items-center gap-2 border-b border-slate-100 px-5 py-2">
              <Text className="flex-1 text-lg font-bold text-slate-900" accessibilityRole="header">
                Conexión y sincronización
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar detalles de sincronización"
                className="h-11 w-11 items-center justify-center rounded-xl active:bg-slate-100"
                style={{ minHeight: 44, minWidth: 44 }}
                onPress={() => setDetailsOpen(false)}
              >
                <X size={20} color="#475569" />
              </Pressable>
            </View>
            <ScrollView contentContainerClassName="gap-4 px-5 py-4" style={{ flexGrow: 0 }}>
              <ColdStartNotice />
              <Detail label="Dispositivo" value={presentation.deviceLabel} />
              <Detail label="Servidor" value={serverLabel} />
              <Detail label="Sincronización" value={presentation.phaseLabel} />
              <Detail label="Datos locales" value={presentation.pendingLabel} />
              <Detail
                label="Última sincronización correcta"
                value={
                  state.lastSyncedAt === null
                    ? 'Todavía no se ha completado ninguna'
                    : new Date(state.lastSyncedAt).toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: false,
                      })
                }
              />
              {state.error && (
                <Text
                  className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
                  accessibilityLiveRegion="polite"
                >
                  {state.error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: state.status === 'syncing' }}
                disabled={state.status === 'syncing'}
                className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 active:bg-teal-800 disabled:opacity-50"
                style={{ minHeight: 44 }}
                onPress={() => void state.retry()}
              >
                {state.status === 'syncing' ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <RefreshCw color="white" size={18} />
                )}
                <Text className="font-semibold text-white">
                  {state.status === 'syncing' ? 'Sincronizando…' : 'Reintentar'}
                </Text>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="text-xs font-semibold text-slate-500">{label}</Text>
      <Text className="text-base text-slate-800">{value}</Text>
    </View>
  );
}
