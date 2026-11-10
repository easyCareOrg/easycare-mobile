import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { BarcodeScanningResult } from 'expo-camera';
import { AlertCircle, Camera, Check, KeyRound, QrCode, X } from 'lucide-react-native';
import { acceptInvitation, isApiError } from '@/api';
import type { OnboardingCircleResponse } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import { syncDatabase } from '@/database/sync';
import {
  INVITATION_CODE_LENGTH,
  parseInvitationCodeFromInput,
  sanitizeManualInviteCode,
} from '@/domain/invitationQr';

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

type Props = {
  visible: boolean;
  onJoined?: (response: OnboardingCircleResponse) => void;
  onClose: () => void;
};

function JoinCircleModalContent({ onJoined, onClose }: Omit<Props, 'visible'>) {
  const { updateAuthenticatedUser } = useAuth();
  const activeElderlyContext = useOptionalActiveElderly();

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
      await syncDatabase();
      activeElderlyContext?.setActiveElderlyId(response.elderlyId);
      onJoined?.(response);
      onClose();
    } catch (err) {
      scanLockRef.current = false;
      setSubmitting(false);
      setError(
        isApiError(err) ? err.message : 'No se pudo unir al círculo. Revisa el código e inténtalo.',
      );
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
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-end bg-black/50"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar ventana para unirse a un círculo"
        disabled={submitting}
        className="flex-1"
        onPress={onClose}
      />

      <View className="max-h-[88%] rounded-t-3xl bg-white px-5 pb-8 pt-5">
        <View className="mb-1 self-center h-1.5 w-12 rounded-full bg-slate-200" />

        <View className="mt-2 flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-teal-50">
              <KeyRound size={22} color="#0f766e" />
            </View>
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
                Unirme a un círculo
              </Text>
              <Text className="mt-0.5 text-xs text-slate-500">
                Introduce el código de 6 caracteres o escanea el código QR
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            disabled={submitting}
            onPress={onClose}
            className="h-10 w-10 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
          >
            <X size={20} color="#475569" />
          </Pressable>
        </View>

        <View className="mt-4 flex-row rounded-2xl bg-slate-100 p-1">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: tab === 'manual' }}
            disabled={submitting}
            onPress={() => {
              setTab('manual');
              setError(null);
            }}
            className={`min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 ${
              tab === 'manual' ? 'bg-white shadow-xs' : ''
            }`}
          >
            <KeyRound size={15} color={tab === 'manual' ? '#0f766e' : '#64748b'} />
            <Text
              className={`text-xs font-bold ${
                tab === 'manual' ? 'text-teal-800' : 'text-slate-600'
              }`}
            >
              Introducir código
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: tab === 'qr' }}
            disabled={submitting}
            onPress={() => {
              setTab('qr');
              setError(null);
              scanLockRef.current = false;
            }}
            className={`min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 ${
              tab === 'qr' ? 'bg-white shadow-xs' : ''
            }`}
          >
            <QrCode size={15} color={tab === 'qr' ? '#0f766e' : '#64748b'} />
            <Text
              className={`text-xs font-bold ${tab === 'qr' ? 'text-teal-800' : 'text-slate-600'}`}
            >
              Escanear QR
            </Text>
          </Pressable>
        </View>

        <ScrollView
          className="mt-4"
          contentContainerClassName="gap-4 pb-2"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {tab === 'manual' ? (
            <View className="rounded-3xl border border-slate-200 bg-slate-50/50 p-4">
              <View className="mb-3 flex-row items-center justify-between">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Código temporal <Text className="text-teal-700">*</Text>
                </Text>
                {isComplete ? (
                  <View className="flex-row items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5">
                    <Check size={12} color="#0f766e" strokeWidth={2.5} />
                    <Text className="text-[11px] font-bold text-teal-800">Completo</Text>
                  </View>
                ) : (
                  <Text className="text-[11px] font-medium text-slate-500">
                    {code.length}/{INVITATION_CODE_LENGTH} caracteres
                  </Text>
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
                      ? 'border-2 border-teal-700 bg-teal-50'
                      : hasChar
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-white';

                    return (
                      <View
                        key={index}
                        className={`h-14 flex-1 items-center justify-center rounded-2xl border ${cellClass}`}
                      >
                        {hasChar ? (
                          <Text className="font-mono text-2xl font-black text-slate-900">
                            {char}
                          </Text>
                        ) : isSlotActive ? (
                          <Text className="text-xl font-bold text-teal-700">|</Text>
                        ) : (
                          <Text className="text-base font-bold text-slate-300">·</Text>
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
                <Text className="text-[11px] text-slate-500">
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
                    className="flex-row items-center gap-1 rounded-xl bg-slate-200/70 px-2.5 py-1 active:bg-slate-200"
                  >
                    <X size={12} color="#475569" />
                    <Text className="text-xs font-semibold text-slate-600">Borrar</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : !CameraViewComponent ? (
            <View className="items-center gap-3 rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <Camera size={28} color="#64748b" />
              <Text className="text-center text-sm font-bold text-slate-800">
                Escáner de cámara no disponible en este entorno
              </Text>
              <Text className="text-center text-xs leading-5 text-slate-500">
                Puedes introducir directamente el código manual de 6 caracteres que aparece debajo
                del QR de invitación.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTab('manual')}
                className="mt-1 rounded-xl bg-teal-700 px-4 py-2.5 active:bg-teal-800"
              >
                <Text className="text-xs font-bold text-white">Usar código manual</Text>
              </Pressable>
            </View>
          ) : cameraGranted === false ? (
            <View className="items-center gap-3 rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <Camera size={28} color="#0f766e" />
              <Text className="text-center text-sm font-bold text-slate-900">
                Permiso de cámara necesario
              </Text>
              <Text className="text-center text-xs leading-5 text-slate-500">
                Autoriza el acceso a la cámara para escanear el código QR mostrado por el
                coordinador familiar.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Permitir acceso a la cámara"
                onPress={() => {
                  void requestCameraAccess();
                }}
                className="mt-1 rounded-xl bg-teal-700 px-4 py-2.5 active:bg-teal-800"
              >
                <Text className="text-xs font-bold text-white">Permitir cámara</Text>
              </Pressable>
            </View>
          ) : cameraGranted === null ? (
            <View className="items-center gap-2 py-8">
              <ActivityIndicator color="#0f766e" />
              <Text className="text-xs text-slate-500">Preparando cámara…</Text>
            </View>
          ) : (
            <View className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-900">
              <View style={{ height: 240, width: '100%' }}>
                <CameraViewComponent
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={submitting ? undefined : handleBarcodeScanned}
                />
              </View>
              <View className="bg-slate-900 px-4 py-3">
                <Text className="text-center text-xs font-medium text-slate-200">
                  {submitting
                    ? 'Código detectado · Vinculando círculo…'
                    : 'Apunta al código QR generado desde «Invitar al círculo»'}
                </Text>
              </View>
            </View>
          )}

          {error ? (
            <View className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
              <AlertCircle size={18} color="#e11d48" />
              <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
            </View>
          ) : null}

          {tab === 'manual' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Unirme al círculo"
              disabled={!isComplete || submitting}
              onPress={handleManualSubmit}
              className="min-h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3.5 active:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text className="text-base font-bold text-white">Vinculando círculo…</Text>
                </>
              ) : (
                <Text className="text-base font-bold text-white">Unirme al círculo</Text>
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

export function JoinCircleModal({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={rest.onClose}>
      {visible ? <JoinCircleModalContent {...rest} /> : null}
    </Modal>
  );
}
