import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, CloudOff, ShieldAlert, Trash2, X } from 'lucide-react-native';
import { ui } from '@/constants/theme';

export type LogoutGuardState =
  | { visible: false }
  | {
      visible: true;
      reason: 'blocked_offline' | 'aborted_sync_error';
      errorMessage?: string;
    };

interface LogoutGuardModalProps {
  state: LogoutGuardState;
  isForcingLogout: boolean;
  onClose: () => void;
  onConfirmForceLogout: () => void;
}

export function LogoutGuardModal({
  state,
  isForcingLogout,
  onClose,
  onConfirmForceLogout,
}: LogoutGuardModalProps) {
  if (!state.visible) {
    return null;
  }

  return (
    <LogoutGuardModalSheet
      reason={state.reason}
      errorMessage={state.errorMessage}
      isForcingLogout={isForcingLogout}
      onClose={onClose}
      onConfirmForceLogout={onConfirmForceLogout}
    />
  );
}

interface LogoutGuardModalSheetProps {
  reason: 'blocked_offline' | 'aborted_sync_error';
  errorMessage?: string;
  isForcingLogout: boolean;
  onClose: () => void;
  onConfirmForceLogout: () => void;
}

function LogoutGuardModalSheet({
  reason,
  errorMessage,
  isForcingLogout,
  onClose,
  onConfirmForceLogout,
}: LogoutGuardModalSheetProps) {
  const [confirmStep, setConfirmStep] = useState<'initial' | 'double_confirm'>('initial');
  const isOffline = reason === 'blocked_offline';

  const handleDismiss = () => {
    if (isForcingLogout) {
      return;
    }
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleDismiss}>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)' }}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso de cierre de sesión"
          onPress={handleDismiss}
        />
        <SafeAreaView
          edges={['bottom', 'left', 'right']}
          className="rounded-t-3xl bg-white"
          accessibilityViewIsModal
          onAccessibilityEscape={handleDismiss}
        >
          <View className="flex-row items-center justify-between border-b border-slate-100 px-5 py-3">
            <View className="flex-1 flex-row items-center gap-2.5 pr-2">
              <View
                className={`h-10 w-10 items-center justify-center rounded-xl ${
                  confirmStep === 'double_confirm' ? 'bg-red-100' : 'bg-amber-100'
                }`}
              >
                {confirmStep === 'double_confirm' ? (
                  <ShieldAlert size={22} color="#b91c1c" />
                ) : isOffline ? (
                  <CloudOff size={22} color="#b45309" />
                ) : (
                  <AlertTriangle size={22} color="#b45309" />
                )}
              </View>
              <Text className="flex-1 text-lg font-bold text-slate-900" accessibilityRole="header">
                {confirmStep === 'double_confirm'
                  ? 'Confirmar borrado definitivo'
                  : isOffline
                    ? 'Cambios pendientes sin conexión'
                    : 'No se pudo sincronizar'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar modal"
              disabled={isForcingLogout}
              className="h-11 w-11 items-center justify-center rounded-xl active:bg-slate-100"
              onPress={handleDismiss}
            >
              <X size={20} color="#475569" />
            </Pressable>
          </View>

          {confirmStep === 'initial' ? (
            <View className="gap-4 px-5 py-5">
              <Text className="text-base leading-6 text-slate-700" accessibilityLiveRegion="polite">
                {isOffline
                  ? 'Tienes registros de cuidados pendientes de subir y no tienes conexión. Espera a tener cobertura para cerrar sesión sin perderlos.'
                  : 'No se han podido subir tus registros de cuidados pendientes al servidor. Se ha cancelado el cierre de sesión para evitar que se pierdan.'}
              </Text>

              {!isOffline && errorMessage ? (
                <View className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <Text className="text-sm text-amber-900">{errorMessage}</Text>
                </View>
              ) : null}

              <View className="mt-2 gap-3">
                <Pressable
                  accessibilityRole="button"
                  className={ui.primaryButton}
                  onPress={handleDismiss}
                >
                  <Text className={ui.buttonText}>Entendido, seguir trabajando</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  className={ui.dangerButton}
                  onPress={() => setConfirmStep('double_confirm')}
                >
                  <Trash2 size={18} color="#b91c1c" />
                  <Text className="text-center text-sm font-semibold text-red-700">
                    Forzar cierre de sesión y borrar datos no guardados
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="gap-4 px-5 py-5">
              <View className="rounded-2xl border border-red-200 bg-red-50 p-4">
                <Text className="text-base font-bold text-red-900">
                  ¿Estás completamente seguro/a?
                </Text>
                <Text className="mt-1.5 text-sm leading-5 text-red-800">
                  Esta es una salida de emergencia irreversible. Se ejecutará el vaciado completo de
                  la base de datos local y todos los registros de cuidados no sincronizados se
                  perderán para siempre.
                </Text>
              </View>

              <View className="mt-2 gap-3">
                <Pressable
                  accessibilityRole="button"
                  disabled={isForcingLogout}
                  className={ui.secondaryButton}
                  onPress={handleDismiss}
                >
                  <Text className="text-base font-semibold text-slate-800">
                    Cancelar y conservar mis datos
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={isForcingLogout}
                  className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3 active:bg-red-800 disabled:opacity-50"
                  onPress={onConfirmForceLogout}
                >
                  {isForcingLogout ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Trash2 size={18} color="#ffffff" />
                  )}
                  <Text className="text-base font-semibold text-white">
                    {isForcingLogout
                      ? 'Borrando datos y saliendo…'
                      : 'Sí, borrar datos no guardados y salir'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}
