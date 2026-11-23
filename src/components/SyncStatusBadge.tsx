import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, RefreshCw, Wifi, WifiOff, X } from 'lucide-react-native';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { useColdStartStatus } from '@/hooks/useColdStartStatus';
import { useSyncStatus } from '@/sync/SyncProvider';
import { getSyncPresentation, type SyncBadgeKind } from '@/sync/statusPresentation';

const PALETTES = {
  connected: { color: '#047857', backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  offline: { color: '#e11d48', backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  unavailable: { color: '#e11d48', backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  pending: { color: '#b45309', backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  error: { color: '#b45309', backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  syncing: { color: '#1d4ed8', backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  checking: { color: '#475569', backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
};

function SyncStatusIcon({ kind, color }: { kind: SyncBadgeKind; color: string }) {
  switch (kind) {
    case 'offline':
    case 'unavailable':
      return <WifiOff size={18} color={color} strokeWidth={1.8} />;
    case 'error':
      return <AlertCircle size={18} color={color} strokeWidth={1.8} />;
    default:
      return <Wifi size={18} color={color} strokeWidth={1.8} />;
  }
}

/** `variant` se conserva por compatibilidad; el badge es siempre solo icono. */
export function SyncStatusBadge(_props?: { variant?: 'full' | 'compact' }) {
  const state = useSyncStatus();
  const coldStart = useColdStartStatus();
  const presentation = getSyncPresentation(state);
  const palette = PALETTES[presentation.kind];
  const [detailsOpen, setDetailsOpen] = useState(false);
  const spinning = presentation.kind === 'checking' || presentation.kind === 'syncing';
  const wakingServer = coldStart.isWakingUp && spinning;
  const badgeLabel = wakingServer ? 'Despertando…' : presentation.label;
  const serverLabel = wakingServer
    ? `Iniciando tras inactividad (${coldStart.elapsedSeconds}s)…`
    : presentation.serverLabel;
  const showCount =
    state.pendingCount !== null &&
    state.pendingCount > 0 &&
    (presentation.kind === 'pending' ||
      presentation.kind === 'offline' ||
      presentation.kind === 'unavailable' ||
      presentation.kind === 'error');

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Estado: ${badgeLabel}. ${presentation.pendingLabel}. Mostrar detalles.`}
        accessibilityHint="Abre el estado de conexión y sincronización"
        accessibilityState={{ expanded: detailsOpen }}
        accessibilityLiveRegion="polite"
        className="min-h-11 min-w-11 items-center justify-center"
        style={{ minHeight: 44, minWidth: 44 }}
        onPress={() => setDetailsOpen(true)}
      >
        <View
          className="h-10 flex-row items-center justify-center gap-1 rounded-xl border px-2.5"
          style={{
            backgroundColor: palette.backgroundColor,
            borderColor: palette.borderColor,
            minWidth: 40,
          }}
        >
          {spinning ? (
            <ActivityIndicator size="small" color={palette.color} />
          ) : (
            <SyncStatusIcon kind={presentation.kind} color={palette.color} />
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
