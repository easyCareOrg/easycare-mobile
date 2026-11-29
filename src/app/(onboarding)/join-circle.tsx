import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import type { BarcodeScanningResult } from 'expo-camera';
import { AlertCircle, ArrowRight, Camera, Check, HelpCircle, X } from 'lucide-react-native';
import { acceptInvitation, isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  Badge,
  Button,
  Card,
  IconBadge,
  NoticeBanner,
  SegmentedControl,
  type SegmentedControlOption,
} from '@/components/ds';
import { OnboardingHeader, OnboardingScreenShell } from '@/components/onboarding';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import { syncDatabase } from '@/database/sync';
import {
  INVITATION_CODE_LENGTH,
  parseInvitationCodeFromInput,
  sanitizeManualInviteCode,
} from '@/domain/invitationQr';
import { iconStrokes, useRoleTheme } from '@/theme';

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

export default function JoinCircleScreen() {
  const router = useRouter();
  const theme = useRoleTheme();
  const { updateAuthenticatedUser } = useAuth();
  const { setActiveElderlyId } = useActiveElderly();

  const [tab, setTab] = useState<TabMode>('manual');
  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraGranted, setCameraGranted] = useState<boolean | null>(null);

  const inputRef = useRef<TextInput>(null);
  const inFlightRef = useRef(false);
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

  function handleCodeChange(value: string) {
    setCode(sanitizeManualInviteCode(value));
    if (error) {
      setError(null);
    }
  }

  async function redeemCode(normalizedCode: string) {
    if (inFlightRef.current) {
      return;
    }

    setError(null);
    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const response = await acceptInvitation({ code: normalizedCode });
      // Flip auth first so RootNavigator can leave onboarding even if sync is slow/fails.
      await updateAuthenticatedUser(authUserFromAuthResponse(response.auth), {
        accessToken: response.auth.accessToken,
        refreshToken: response.auth.refreshToken ?? null,
      });
      setActiveElderlyId(response.elderlyId);
      try {
        await syncDatabase();
      } catch (syncErr) {
        console.warn('[onboarding] Sync after join failed; background sync will retry', syncErr);
      }
    } catch (err) {
      scanLockRef.current = false;
      setError(isApiError(err) ? err.message : 'No se pudo unir al círculo. Revisa el código.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  function handleJoin() {
    const normalized = sanitizeManualInviteCode(code);
    if (normalized.length < INVITATION_CODE_LENGTH) {
      setError('Introduce el código completo de 6 caracteres.');
      inputRef.current?.focus();
      return;
    }
    void redeemCode(normalized);
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanLockRef.current || inFlightRef.current || submitting) {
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
  const slots = Array.from({ length: INVITATION_CODE_LENGTH }, (_, i) => code[i] ?? '');
  const CameraViewComponent = cameraModule?.CameraView;

  return (
    <OnboardingScreenShell
      keyboardAvoiding
      header={
        <OnboardingHeader
          badge="Invitación"
          backDisabled={submitting}
          title="Unirme con código"
          subtitle="Introduce el código de 6 caracteres o escanea el QR facilitado por el coordinador familiar para integrarte en su círculo de cuidado."
        />
      }
      footer={
        tab === 'manual' ? (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!isComplete || submitting}
            label={submitting ? 'Verificando código…' : 'Unirme al círculo'}
            accessibilityLabel="Unirme al círculo de cuidado"
            rightIcon={
              <ArrowRight
                size={18}
                color={theme.brand.onPrimary}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={handleJoin}
          />
        ) : undefined
      }
    >
      <View className="w-full gap-4">
        {/* Manual vs QR segmented selector */}
        <SegmentedControl
          options={JOIN_TABS}
          value={tab}
          onChange={(nextTab) => {
            if (submitting) return;
            setTab(nextTab);
            setError(null);
            if (nextTab === 'qr') {
              scanLockRef.current = false;
            }
          }}
        />

        {tab === 'manual' ? (
          <Card variant="muted" className="p-5">
            <View className="mb-3 flex-row items-center justify-between gap-2">
              <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                Código de acceso <Text className="text-brand-dark">*</Text>
              </Text>
              {isComplete ? (
                <View className="flex-row items-center gap-1 rounded-pill bg-brand-soft px-2.5 py-0.5">
                  <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
                  <Text className="font-sans-semibold text-[11px] text-brand-dark">Completo</Text>
                </View>
              ) : (
                <Badge
                  label={`${code.length} de ${INVITATION_CODE_LENGTH} caracteres`}
                  tone="neutral"
                  className="bg-surface px-2.5 py-0.5"
                  textClassName="text-[11px]"
                />
              )}
            </View>

            {/* Interactive 6-Cell Code Display with Accessible Overlay Input */}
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
                onChangeText={handleCodeChange}
                maxLength={INVITATION_CODE_LENGTH}
                autoCapitalize="characters"
                autoCorrect={false}
                keyboardType="default"
                returnKeyType="go"
                editable={!submitting}
                onSubmitEditing={() => {
                  if (isComplete && !submitting) {
                    handleJoin();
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
                  hitSlop={8}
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

        {/* Informative Card: Where to find the code */}
        <Card variant="outlined" className="flex-row items-start gap-3 p-4">
          <IconBadge
            size={40}
            tone="brand"
            icon={
              <HelpCircle size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            }
          />
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[14px] leading-[20px] text-ink">
              ¿Dónde encuentro este código?
            </Text>
            <Text className="mt-1 font-sans text-[12px] leading-[18px] text-ink-muted">
              El coordinador familiar puede crearlo desde la app en «Invitar al círculo» y
              compartírtelo por WhatsApp, mensaje o en persona.
            </Text>
          </View>
        </Card>

        {/* Waiting Room Secondary Card */}
        <Card
          variant="soft"
          disabled={submitting}
          accessibilityLabel="Ir a la sala de espera si no tienes código"
          onPress={() => router.push('/waiting-room' as Href)}
          className="flex-row items-center justify-between gap-3 p-4 disabled:opacity-50"
        >
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[14px] leading-[20px] text-ink">
              ¿Todavía no tienes un código de invitación?
            </Text>
            <Text className="mt-0.5 font-sans text-[12px] leading-[18px] text-ink-muted">
              Accede a la sala de espera para verificar tu perfil hasta recibir la invitación.
            </Text>
          </View>
          <View className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-border">
            <ArrowRight size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </View>
        </Card>

        <NoticeBanner message="Al introducir el código te vincularás con el rol de esa invitación (cuidador, familiar o adulto sénior) y accederás a lo previsto en ese círculo de cuidado." />

        <ColdStartNotice activeAction={submitting} />

        {error ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
          >
            <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
              {error}
            </Text>
          </View>
        ) : null}
      </View>
    </OnboardingScreenShell>
  );
}
