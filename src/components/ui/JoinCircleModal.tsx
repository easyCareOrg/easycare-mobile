import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { BarcodeScanningResult } from 'expo-camera';
import { AlertCircle, Camera, Check, KeyRound, X } from 'lucide-react-native';
import { acceptInvitation, isApiError } from '@/api';
import type { OnboardingCircleResponse } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  IconBadge,
  SegmentedControl,
  type SegmentedControlOption,
} from '@/components/ds';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import { syncDatabase } from '@/database/sync';
import {
  INVITATION_CODE_LENGTH,
  parseInvitationCodeFromInput,
  sanitizeManualInviteCode,
} from '@/domain/invitationQr';
import { iconStrokes, useRoleTheme } from '@/theme';
import { BottomSheetModal } from './BottomSheetModal';

type CameraModule = typeof import('expo-camera');

function loadCameraModule(): CameraModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-camera') as CameraModule;
  } catch {
    return null;
  }
}

const cameraModule = loadCameraModule();

type TabMode = 'manual' | 'qr';

const JOIN_TABS: readonly SegmentedControlOption<TabMode>[] = [
  { key: 'manual', label: 'Introducir código' },
  { key: 'qr', label: 'Escanear QR' },
];

type Props = {
  visible: boolean;
  onJoined?: (response: OnboardingCircleResponse) => void;
  onClose: () => void;
};

function JoinCircleModalContent({ onJoined, onClose }: Omit<Props, 'visible'>) {
  const theme = useRoleTheme();
  const { updateAuthenticatedUser } = useAuth();
  const activeElderlyContext = useOptionalActiveElderly();
  const isDualRole = Boolean(
    activeElderlyContext?.canCoordinate && activeElderlyContext?.canCaregive,
  );

  const [tab, setTab] = useState<TabMode>('manual');
  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraGranted, setCameraGranted] = useState<boolean | null>(null);

  const inputRef = useRef<TextInput>(null);
  const scanLockRef = useRef(false);

  useEffect(() => {
    if (tab !== 'qr' || !cameraModule) {
      return;
    }
    let cancelled = false;
    void cameraModule.Camera.getCameraPermissionsAsync()
      .then((perm) => {
        if (!cancelled) {
          setCameraGranted(perm.granted);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraGranted(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  async function requestCameraAccess() {
    if (!cameraModule) {
      return;
    }
    try {
      const perm = await cameraModule.Camera.requestCameraPermissionsAsync();
      setCameraGranted(perm.granted);
    } catch {
      setCameraGranted(false);
    }
  }

  async function redeemCode(normalizedCode: string) {
    setError(null);
    setSubmitting(true);
    try {
      const response = await acceptInvitation({ code: normalizedCode });
      await updateAuthenticatedUser(authUserFromAuthResponse(response.auth), {
        accessToken: response.auth.accessToken,
        refreshToken: response.auth.refreshToken ?? null,
      });
      activeElderlyContext?.setActiveElderlyId(response.elderlyId);
      try {
        await syncDatabase();
      } catch (syncErr) {
        console.warn('[join-circle] Sync after redeem failed; background sync will retry', syncErr);
      }
      onJoined?.(response);
      onClose();
    } catch (err) {
      scanLockRef.current = false;
      setError(
        isApiError(err) ? err.message : 'No se pudo unir al círculo. Revisa el código e inténtalo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleManualSubmit() {
    const normalized = sanitizeManualInviteCode(code);
    if (normalized.length < INVITATION_CODE_LENGTH) {
      setError('Introduce el código completo de 6 caracteres.');
      inputRef.current?.focus();
      return;
    }
    void redeemCode(normalized);
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanLockRef.current || submitting) {
      return;
    }
    const parsed = parseInvitationCodeFromInput(result.data);
    if (!parsed) {
      setError('El código QR escaneado no corresponde a una invitación válida de easyCare.');
      return;
    }
    scanLockRef.current = true;
    setCode(parsed);
    void redeemCode(parsed);
  }

  const isComplete = code.length === INVITATION_CODE_LENGTH;
  const slots = Array.from({ length: INVITATION_CODE_LENGTH }, (_, idx) => code[idx] ?? '');
  const CameraViewComponent = cameraModule?.CameraView;

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={submitting}
      dismissLabel="Cerrar ventana para unirse a un círculo"
      maxHeight="88%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <IconBadge
            size={44}
            tone="brand"
            icon={<KeyRound size={21} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          />
          <View className="min-w-0 flex-1">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              Unirme a un círculo
            </AppText>
            <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
              Introduce el código de 6 caracteres o escanea el código QR
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          disabled={submitting}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View className="mt-4">
        <SegmentedControl
          options={JOIN_TABS}
          value={tab}
          dualRole={isDualRole}
          onChange={(nextTab) => {
            if (submitting) return;
            setTab(nextTab);
            setError(null);
            if (nextTab === 'qr') {
              scanLockRef.current = false;
            }
          }}
        />
      </View>

      <ScrollView
        className="mt-4"
        contentContainerClassName="gap-4 pb-2"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {tab === 'manual' ? (
          <Card variant="muted" className="p-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                Código temporal <Text className="text-brand-dark">*</Text>
              </Text>
              {isComplete ? (
                <View className="flex-row items-center gap-1 rounded-pill bg-brand-soft px-2.5 py-0.5">
                  <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
                  <Text className="font-sans-semibold text-[11px] text-brand-dark">Completo</Text>
                </View>
              ) : (
                <Badge
                  label={`${code.length}/${INVITATION_CODE_LENGTH} caracteres`}
                  tone="neutral"
                  className="bg-surface px-2.5 py-0.5"
                  textClassName="text-[11px]"
                />
              )}
            </View>

            <Pressable
              accessibilityRole="none"
              accessibilityLabel="Campo de código de invitación de 6 caracteres"
              onPress={() => inputRef.current?.focus()}
              className="relative w-full"
            >
              <View className="flex-row items-center justify-between gap-2">
                {slots.map((char, index) => {
                  const isSlotActive = isFocused && index === code.length;
                  const hasChar = Boolean(char);
                  const cellClass = isSlotActive
                    ? 'border-2 border-brand-dark bg-brand-soft'
                    : hasChar
                      ? 'border-[1.5px] border-brand-dark bg-surface'
                      : 'border border-brand-border bg-surface';

                  return (
                    <View
                      key={index}
                      className={`h-14 flex-1 items-center justify-center rounded-compact ${cellClass}`}
                    >
                      {hasChar ? (
                        <Text className="font-mono text-2xl font-bold text-ink">{char}</Text>
                      ) : isSlotActive ? (
                        <Text className="font-sans-bold text-xl text-brand-dark">|</Text>
                      ) : (
                        <Text className="font-sans-bold text-base text-brand-border">·</Text>
                      )}
                    </View>
                  );
                })}
              </View>

              <TextInput
                ref={inputRef}
                value={code}
                onChangeText={(val) => {
                  setCode(sanitizeManualInviteCode(val));
                  if (error) {
                    setError(null);
                  }
                }}
                maxLength={INVITATION_CODE_LENGTH}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!submitting}
                returnKeyType="go"
                onSubmitEditing={() => {
                  if (isComplete && !submitting) {
                    handleManualSubmit();
                  }
                }}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  opacity: 0,
                }}
              />
            </Pressable>

            <View className="mt-3 flex-row items-center justify-between">
              <Text className="font-sans text-[11px] text-ink-muted">
                No distingue mayúsculas ni minúsculas.
              </Text>
              {code.length > 0 && !submitting ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Borrar código"
                  onPress={() => {
                    setCode('');
                    setError(null);
                    inputRef.current?.focus();
                  }}
                  className="flex-row items-center gap-1 rounded-pill bg-surface px-2.5 py-1 active:opacity-75"
                >
                  <X size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                  <Text className="font-sans-medium text-[11px] text-ink-muted">Borrar</Text>
                </Pressable>
              ) : null}
            </View>
          </Card>
        ) : !CameraViewComponent ? (
          <Card variant="muted" className="items-center gap-3 p-6">
            <IconBadge
              size={48}
              tone="brand"
              icon={<Camera size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
            />
            <Text className="text-center font-sans-semibold text-[14px] text-ink">
              Escáner de cámara no disponible en este entorno
            </Text>
            <Text className="text-center font-sans text-[12px] leading-[18px] text-ink-muted">
              Puedes introducir directamente el código manual de 6 caracteres que aparece debajo del
              QR de invitación.
            </Text>
            <Button
              label="Usar código manual"
              variant="brand"
              size="sm"
              onPress={() => setTab('manual')}
              className="mt-1 self-center"
            />
          </Card>
        ) : cameraGranted === false ? (
          <Card variant="muted" className="items-center gap-3 p-6">
            <IconBadge
              size={48}
              tone="brand"
              icon={<Camera size={24} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
            />
            <Text className="text-center font-sans-semibold text-[14px] text-ink">
              Permiso de cámara necesario
            </Text>
            <Text className="text-center font-sans text-[12px] leading-[18px] text-ink-muted">
              Autoriza el acceso a la cámara para escanear el código QR mostrado por el coordinador
              familiar.
            </Text>
            <Button
              label="Permitir cámara"
              accessibilityLabel="Permitir acceso a la cámara"
              variant="primary"
              size="sm"
              onPress={() => {
                void requestCameraAccess();
              }}
              className="mt-1 self-center"
            />
          </Card>
        ) : cameraGranted === null ? (
          <View className="items-center gap-2 py-8">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[12px] text-ink-muted">Preparando cámara…</Text>
          </View>
        ) : (
          <View className="overflow-hidden rounded-card border-[1.5px] border-brand-border bg-ink">
            <View style={{ height: 240, width: '100%' }}>
              <CameraViewComponent
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={submitting ? undefined : handleBarcodeScanned}
              />
            </View>
            <View className="bg-ink px-4 py-3">
              <Text className="text-center font-sans-medium text-[12px] text-white">
                {submitting
                  ? 'Código detectado · Vinculando círculo…'
                  : 'Apunta al código QR generado desde «Invitar al círculo»'}
              </Text>
            </View>
          </View>
        )}

        {error ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
          >
            <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
              {error}
            </Text>
          </View>
        ) : null}

        {tab === 'manual' ? (
          <Button
            label={submitting ? 'Vinculando círculo…' : 'Unirme al círculo'}
            accessibilityLabel="Unirme al círculo"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!isComplete || submitting}
            onPress={handleManualSubmit}
          />
        ) : null}
      </ScrollView>
    </BottomSheetModal>
  );
}

export function JoinCircleModal({ visible, ...rest }: Props) {
  if (!visible) {
    return null;
  }
  return <JoinCircleModalContent {...rest} />;
}
