import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, CloudOff, ShieldAlert, Trash2, X } from 'lucide-react-native';
import { vars } from 'nativewind';
import { useAuth, type LogoutGuardState } from '@/auth/AuthContext';
import { AppText, Badge, Button, IconBadge, NoticeBanner } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

export type { LogoutGuardState };

interface LogoutGuardModalProps {
  state: LogoutGuardState;
  isForcingLogout: boolean;
  onClose: () => void;
  onConfirmForceLogout: () => void;
}

export function LogoutGuardHost() {
  const { logoutGuard, isForcingLogout, dismissLogoutGuard, forceLogout } = useAuth();
  return (
    <LogoutGuardModal
      state={logoutGuard}
      isForcingLogout={isForcingLogout}
      onClose={dismissLogoutGuard}
      onConfirmForceLogout={() => void forceLogout()}
    />
  );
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
  const theme = useRoleTheme();
  const cssVarsStyle = useMemo(() => vars(theme.cssVariables), [theme]);
  const [confirmStep, setConfirmStep] = useState<'initial' | 'double_confirm'>('initial');
  const isOffline = reason === 'blocked_offline';
  const isDoubleConfirm = confirmStep === 'double_confirm';

  const handleDismiss = () => {
    if (isForcingLogout) {
      return;
    }
    onClose();
  };

  return (
    <BottomSheetModal
      visible
      onClose={handleDismiss}
      dismissDisabled={isForcingLogout}
      dismissLabel="Cerrar aviso de cierre de sesión"
      keyboardAvoiding={false}
      maxHeight="85%"
      sheetStyle={{ paddingTop: 14 }}
    >
      {/* Injects DS CSS variables inside the Modal portal even when mounted under AuthProvider. */}
      <View style={cssVarsStyle} accessibilityViewIsModal onAccessibilityEscape={handleDismiss}>
        <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

        <View className="flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1 flex-row items-center gap-3">
            <IconBadge
              size={44}
              tone={isDoubleConfirm ? 'danger' : 'warning'}
              icon={
                isDoubleConfirm ? (
                  <ShieldAlert
                    size={22}
                    color={theme.status.danger}
                    strokeWidth={iconStrokes.regular}
                  />
                ) : isOffline ? (
                  <CloudOff size={22} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                ) : (
                  <AlertTriangle
                    size={22}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.regular}
                  />
                )
              }
            />

            <AppText
              variant="subtitle"
              tone={isDoubleConfirm ? 'danger' : 'brandDark'}
              accessibilityRole="header"
              className="flex-1"
            >
              {isDoubleConfirm
                ? 'Confirmar borrado definitivo'
                : isOffline
                  ? 'Cambios pendientes sin conexión'
                  : 'No se pudo sincronizar'}
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar modal"
            disabled={isForcingLogout}
            hitSlop={6}
            onPress={handleDismiss}
            className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
          >
            <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>

        <ScrollView
          className="mt-4"
          style={{ flexGrow: 0 }}
          contentContainerClassName="gap-4 pb-1"
          showsVerticalScrollIndicator={false}
        >
          {confirmStep === 'initial' ? (
            <>
              <Text
                className="font-sans text-[14px] leading-[21px] text-ink"
                accessibilityLiveRegion="polite"
              >
                {isOffline
                  ? 'Tienes registros de cuidados pendientes de subir y no tienes conexión. Espera a tener cobertura para cerrar sesión sin perderlos.'
                  : 'No se han podido subir tus registros de cuidados pendientes al servidor. Se ha cancelado el cierre de sesión para evitar que se pierdan.'}
              </Text>

              {!isOffline && errorMessage ? <NoticeBanner message={errorMessage} /> : null}

              <View className="mt-1 gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  label="Entendido, seguir trabajando"
                  textClassName="shrink text-center"
                  onPress={handleDismiss}
                />

                <Button
                  variant="danger"
                  size="md"
                  fullWidth
                  label="Forzar cierre de sesión y borrar datos no guardados"
                  leftIcon={
                    <Trash2
                      size={iconSizes.sm}
                      color={theme.status.danger}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                  textClassName="shrink text-center"
                  onPress={() => setConfirmStep('double_confirm')}
                />
              </View>
            </>
          ) : (
            <>
              <Badge label="Salida de emergencia irreversible" tone="danger" />

              <View className="gap-1.5 rounded-card border border-red-200 bg-red-50 p-4">
                <Text className="font-serif-semibold text-[16px] leading-[22px] text-red-900">
                  ¿Estás completamente seguro/a?
                </Text>
                <Text className="font-sans text-[13px] leading-[19px] text-red-800">
                  Esta es una salida de emergencia irreversible. Se ejecutará el vaciado completo de
                  la base de datos local y todos los registros de cuidados no sincronizados se
                  perderán para siempre.
                </Text>
              </View>

              <View className="mt-1 gap-3">
                <Button
                  variant="outline"
                  size="lg"
                  fullWidth
                  disabled={isForcingLogout}
                  label="Cancelar y conservar mis datos"
                  style={{ borderRadius: radii.pill }}
                  textClassName="shrink text-center"
                  onPress={handleDismiss}
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Sí, borrar datos no guardados y salir"
                  accessibilityState={{ disabled: isForcingLogout, busy: isForcingLogout }}
                  disabled={isForcingLogout}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed && !isForcingLogout ? 0.98 : 1 }] },
                  ]}
                  className="min-h-[50px] w-full flex-row items-center justify-center gap-2.5 rounded-pill bg-red-600 px-5 py-3 active:bg-red-700 disabled:opacity-50"
                  onPress={onConfirmForceLogout}
                >
                  {isForcingLogout ? (
                    <ActivityIndicator color={palette.neutral.surface} size="small" />
                  ) : (
                    <Trash2
                      size={18}
                      color={palette.neutral.surface}
                      strokeWidth={iconStrokes.regular}
                    />
                  )}
                  <Text className="shrink text-center font-sans-semibold text-[15px] text-white">
                    {isForcingLogout
                      ? 'Borrando datos y saliendo…'
                      : 'Sí, borrar datos no guardados y salir'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </BottomSheetModal>
  );
}
