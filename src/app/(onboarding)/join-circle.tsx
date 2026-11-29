import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import type { BarcodeScanningResult } from 'expo-camera';
import { AlertCircle, ArrowRight, Camera, Check, HelpCircle, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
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

export default function JoinCircleScreen() {
  const { t } = useTranslation('onboarding');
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

  const joinTabs: readonly SegmentedControlOption<TabMode>[] = [
    { key: 'manual', label: t('join.tabs.manual') },
    { key: 'qr', label: t('join.tabs.qr') },
  ];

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
      setError(isApiError(err) ? err.message : t('join.errors.joinFailed'));
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  function handleJoin() {
    const normalized = sanitizeManualInviteCode(code);
    if (normalized.length < INVITATION_CODE_LENGTH) {
      setError(t('join.errors.incompleteCode'));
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
      setError(t('join.errors.invalidQr'));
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
          badge={t('join.badge')}
          backDisabled={submitting}
          title={t('join.title')}
          subtitle={t('join.subtitle')}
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
            label={submitting ? t('join.submitting') : t('join.submit')}
            accessibilityLabel={t('join.submitA11y')}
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
          options={joinTabs}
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
                {t('join.codeLabel')} <Text className="text-brand-dark">*</Text>
              </Text>
              {isComplete ? (
                <View className="flex-row items-center gap-1 rounded-pill bg-brand-soft px-2.5 py-0.5">
                  <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
                  <Text className="font-sans-semibold text-[11px] text-brand-dark">
                    {t('join.complete')}
                  </Text>
                </View>
              ) : (
                <Badge
                  label={t('join.charsCount', {
                    current: code.length,
                    total: INVITATION_CODE_LENGTH,
                  })}
                  tone="neutral"
                  className="bg-surface px-2.5 py-0.5"
                  textClassName="text-[11px]"
                />
              )}
            </View>

            {/* Interactive 6-Cell Code Display with Accessible Overlay Input */}
            <Pressable
              accessibilityRole="none"
              accessibilityLabel={t('join.codeFieldA11y')}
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
                {t('join.caseInsensitive')}
              </Text>
              {code.length > 0 && !submitting ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('join.clearCodeA11y')}
                  onPress={() => {
                    setCode('');
                    setError(null);
                    inputRef.current?.focus();
                  }}
                  hitSlop={8}
                  className="flex-row items-center gap-1 rounded-pill bg-surface px-2.5 py-1 active:opacity-75"
                >
                  <X size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                  <Text className="font-sans-medium text-[11px] text-ink-muted">
                    {t('join.clear')}
                  </Text>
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
              {t('join.camera.unavailableTitle')}
            </Text>
            <Text className="text-center font-sans text-[12px] leading-[18px] text-ink-muted">
              {t('join.camera.unavailableBody')}
            </Text>
            <Button
              label={t('join.camera.useManual')}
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
              {t('join.camera.permissionTitle')}
            </Text>
            <Text className="text-center font-sans text-[12px] leading-[18px] text-ink-muted">
              {t('join.camera.permissionBody')}
            </Text>
            <Button
              label={t('join.camera.allow')}
              accessibilityLabel={t('join.camera.allowA11y')}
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
            <Text className="font-sans text-[12px] text-ink-muted">
              {t('join.camera.preparing')}
            </Text>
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
                {submitting ? t('join.camera.detected') : t('join.camera.aim')}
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
              {t('join.where.title')}
            </Text>
            <Text className="mt-1 font-sans text-[12px] leading-[18px] text-ink-muted">
              {t('join.where.body')}
            </Text>
          </View>
        </Card>

        {/* Waiting Room Secondary Card */}
        <Card
          variant="soft"
          disabled={submitting}
          accessibilityLabel={t('join.noCode.a11y')}
          onPress={() => router.push('/waiting-room' as Href)}
          className="flex-row items-center justify-between gap-3 p-4 disabled:opacity-50"
        >
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[14px] leading-[20px] text-ink">
              {t('join.noCode.title')}
            </Text>
            <Text className="mt-0.5 font-sans text-[12px] leading-[18px] text-ink-muted">
              {t('join.noCode.body')}
            </Text>
          </View>
          <View className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-border">
            <ArrowRight size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          </View>
        </Card>

        <NoticeBanner message={t('join.notice')} />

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
