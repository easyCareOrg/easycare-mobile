import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  ClipboardList,
  ScanLine,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react-native';
import { retryPrescriptionScan } from '@/api/endpoints/prescriptionScans';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  NoticeBanner,
  type BadgeTone,
} from '@/components/ds';
import ScanItemReviewCard from '@/components/screens/medication/scan/ScanItemReviewCard';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { Medication } from '@/database/models/Medication';
import type { Prescription } from '@/database/models/Prescription';
import type { PrescriptionScan } from '@/database/models/PrescriptionScan';
import type { PrescriptionScanItem } from '@/database/models/PrescriptionScanItem';
import {
  confirmSelectedItems,
  discardScanAndItems,
  observeItemsForScan,
  parseItemPayload,
} from '@/database/repositories/prescriptionScanItems';
import { replacePrescriptionScanLocalImage } from '@/database/repositories/prescriptionScans';
import {
  hasErrors,
  parseDose,
  validateMedication,
  validatePrescription,
} from '@/domain/medication';
import {
  SCAN_STATUS_LABELS,
  isDuplicateActivePrescription,
  payloadToMedicationDraft,
  payloadToPrescriptionDraft,
  type PrescriptionScanPayload,
} from '@/domain/prescriptionScan';
import { preparePrescriptionScanImage } from '@/services/prescriptionScanImagePrepare';
import { applyServerPrescriptionScanUpdate } from '@/services/prescriptionScanRealtime';
import { drainPrescriptionScanUploads } from '@/services/prescriptionScanUploadWorker';
import { runSyncSafe } from '@/services/syncService';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

type ItemDraftState = {
  selected: boolean;
  payload: PrescriptionScanPayload;
  confirmDuplicate: boolean;
};

function badgeToneForScan(
  status: PrescriptionScan['processingStatus'],
  isUnreadable: boolean,
  isError: boolean,
): BadgeTone {
  if (isUnreadable || isError || status === 'ERROR') {
    return 'danger';
  }
  if (status === 'PENDING') {
    return 'warning';
  }
  return 'brand';
}

export default function PrescriptionScanDetailScreen() {
  const { t } = useTranslation(['medication', 'common']);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { user } = useAuth();
  const { canCoordinate } = useCurrentElderlyPermissions();

  const [scan, setScan] = useState<PrescriptionScan | null>(null);
  // WatermelonDB reuses the same Model reference when columns update; bump revision so React re-renders.
  const [scanRevision, setScanRevision] = useState(0);
  const [items, setItems] = useState<PrescriptionScanItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ItemDraftState>>({});
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = Boolean(id) && loadedId !== id;
  const [syncingItems, setSyncingItems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const completedSyncAttemptedRef = useRef<string | null>(null);

  const allowed = Boolean(
    canCoordinate && user?.userId && scan && scan.coordinatorId === user.userId,
  );

  useEffect(() => {
    if (!id) {
      return;
    }
    const sub = database
      .get<PrescriptionScan>('prescription_scans')
      .query(Q.where('id', id))
      .observeWithColumns([
        'processing_status',
        'failure_code',
        'failure_message',
        'url_type',
        'coordinator_id',
        'local_image_path',
      ])
      .subscribe({
        next: (rows) => {
          setScan(rows[0] ?? null);
          setScanRevision((n) => n + 1);
          setLoadedId(id);
        },
        error: () => setLoadedId(id),
      });
    return () => sub.unsubscribe();
  }, [id]);

  useEffect(() => {
    if (scan?.urlType === 'LOCAL' && scan.processingStatus === 'PENDING') {
      void drainPrescriptionScanUploads();
    }
  }, [scan?.id, scan?.urlType, scan?.processingStatus, scanRevision]);

  useEffect(() => {
    if (
      !scan ||
      scan.processingStatus !== 'COMPLETED' ||
      scan.failureCode === 'UNREADABLE' ||
      items.length > 0 ||
      completedSyncAttemptedRef.current === scan.id
    ) {
      return;
    }
    completedSyncAttemptedRef.current = scan.id;
    let cancelled = false;
    setSyncingItems(true);
    void runSyncSafe().finally(() => {
      if (!cancelled) {
        setSyncingItems(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [scan, scanRevision, items.length]);

  useEffect(() => {
    if (!id) return;
    const sub = observeItemsForScan(id).subscribe({
      next: (rows) => {
        setItems([...rows]);
        setDrafts((prev) => {
          const next = { ...prev };
          for (const item of rows) {
            if (!next[item.id]) {
              next[item.id] = {
                selected: item.status === 'PENDING_REVIEW' || item.status === 'DUPLICATE',
                payload: parseItemPayload(item),
                confirmDuplicate: false,
              };
            }
          }
          return next;
        });
      },
      error: (err) => console.warn('[prescription-scan-detail] items observe failed', err),
    });
    return () => sub.unsubscribe();
  }, [id]);

  useEffect(() => {
    if (!scan?.elderlyId) return;
    const medSub = database
      .get<Medication>('medications')
      .query(Q.where('elderly_id', scan.elderlyId))
      .observe()
      .subscribe(setMedications);
    const rxSub = database
      .get<Prescription>('prescriptions')
      .query(Q.where('elderly_id', scan.elderlyId))
      .observe()
      .subscribe(setPrescriptions);
    return () => {
      medSub.unsubscribe();
      rxSub.unsubscribe();
    };
  }, [scan?.elderlyId]);

  const activeMatchInputs = useMemo(() => {
    const nameById = new Map(medications.map((m) => [m.id, m.name]));
    return prescriptions
      .filter((p) => !p.endDate || p.endDate >= new Date().toISOString().slice(0, 10))
      .map((p) => ({
        medicationName: nameById.get(p.medicationId) ?? '',
        doseAmount: p.doseAmount,
        doseUnit: p.doseUnit,
        frequencyHours: p.frequencyHours,
      }));
  }, [medications, prescriptions]);

  const reviewableItems = items.filter(
    (item) => item.status === 'PENDING_REVIEW' || item.status === 'DUPLICATE',
  );

  const fieldErrorsFor = useCallback(
    (payload: PrescriptionScanPayload) => {
      const medErrors = validateMedication(payloadToMedicationDraft(payload));
      if (!payload.format) {
        medErrors.format = t('validation.formatRequired');
      }
      const rxDraft = payloadToPrescriptionDraft(payload, 'pending');
      const rxErrors = validatePrescription(rxDraft);
      delete rxErrors.medicationId;
      return {
        name: medErrors.name,
        format: medErrors.format,
        doseAmount: rxErrors.dose,
        doseUnit: rxErrors.dose,
        frequencyHours: rxErrors.frequencyHours,
        intakeTime: rxErrors.intakeTime,
        startDate: rxErrors.startDate,
        endDate: rxErrors.endDate,
      };
    },
    [t],
  );

  const pickRetryImage = useCallback(
    async (source: 'library' | 'camera') => {
      if (!scan) return;
      setSaving(true);
      setActionError(null);
      try {
        const permission =
          source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            t('health.permission.title'),
            source === 'camera'
              ? t('scanDetail.permission.camera')
              : t('scanDetail.permission.library'),
          );
          return;
        }

        const result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 1,
                allowsEditing: false,
              })
            : await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 1,
                allowsEditing: false,
                selectionLimit: 1,
              });

        if (result.canceled || !result.assets?.[0]?.uri) {
          return;
        }

        const prepared = await preparePrescriptionScanImage(result.assets[0].uri);
        await replacePrescriptionScanLocalImage(scan, prepared);
        void drainPrescriptionScanUploads();
      } catch (error) {
        setActionError(error instanceof Error ? error.message : t('health.captureFailed'));
      } finally {
        setSaving(false);
      }
    },
    [scan, t],
  );

  const handleRetry = useCallback(async () => {
    if (!scan) return;
    setActionError(null);

    const needsNewCapture =
      scan.failureCode === 'UNREADABLE' ||
      (scan.processingStatus === 'ERROR' &&
        !(scan.urlType === 'REMOTE' && scan.failureCode === 'GROQ_ERROR'));

    if (needsNewCapture) {
      Alert.alert(t('scanDetail.newPhoto.title'), t('scanDetail.newPhoto.message'), [
        { text: t('common:actions.cancel'), style: 'cancel' },
        { text: t('health.scanPicker.library'), onPress: () => void pickRetryImage('library') },
        { text: t('health.scanPicker.camera'), onPress: () => void pickRetryImage('camera') },
      ]);
      return;
    }

    try {
      if (scan.urlType === 'REMOTE' && scan.failureCode === 'GROQ_ERROR') {
        const response = await retryPrescriptionScan(scan.id);
        await applyServerPrescriptionScanUpdate(response, {
          localImagePath: scan.localImagePath ?? undefined,
        });
        void runSyncSafe();
      } else {
        void drainPrescriptionScanUploads();
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('scanDetail.retryFailed'));
    }
  }, [scan, pickRetryImage, t]);

  const handleDiscard = useCallback(() => {
    if (!scan) return;
    const run = async () => {
      setSaving(true);
      setActionError(null);
      try {
        await discardScanAndItems(scan, items);
        router.back();
      } catch (error) {
        setActionError(error instanceof Error ? error.message : t('scanDetail.discardFailed'));
      } finally {
        setSaving(false);
      }
    };

    const message = t('scanDetail.discardConfirm.message');
    if (Platform.OS === 'web') {
      if (window.confirm(message)) void run();
      return;
    }
    Alert.alert(t('scanDetail.discardConfirm.title'), message, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('scanDetail.discard'), style: 'destructive', onPress: () => void run() },
    ]);
  }, [scan, items, router, t]);

  const handleSave = useCallback(async () => {
    if (!scan) return;

    const inputs = reviewableItems.map((item) => {
      const draft = drafts[item.id] ?? {
        selected: true,
        payload: parseItemPayload(item),
        confirmDuplicate: false,
      };
      return {
        itemId: item.id,
        selected: draft.selected,
        payload: draft.payload,
        confirmDuplicate: draft.confirmDuplicate || item.status === 'DUPLICATE',
      };
    });

    const selected = inputs.filter((i) => i.selected);
    for (const input of selected) {
      const errors = fieldErrorsFor(input.payload);
      if (hasErrors(errors) || !parseDose(payloadToPrescriptionDraft(input.payload, 'x').dose)) {
        setShowErrors(true);
        setActionError(t('scanDetail.completeRequired'));
        return;
      }
    }

    const duplicatesNeedingConfirm = selected.filter((input) => {
      const item = reviewableItems.find((r) => r.id === input.itemId);
      const isServerDup = item?.status === 'DUPLICATE';
      const localDup = isDuplicateActivePrescription(activeMatchInputs, {
        medicationName: input.payload.name ?? '',
        doseAmount: input.payload.doseAmount ?? 0,
        doseUnit: input.payload.doseUnit ?? '',
        frequencyHours: input.payload.frequencyHours ?? 0,
      });
      return (isServerDup || localDup) && !input.confirmDuplicate;
    });

    const proceed = async (withDupConfirm: boolean) => {
      setSaving(true);
      setActionError(null);
      try {
        await confirmSelectedItems(
          scan,
          inputs.map((input) => ({
            ...input,
            confirmDuplicate:
              input.confirmDuplicate ||
              (withDupConfirm && duplicatesNeedingConfirm.some((d) => d.itemId === input.itemId)),
          })),
        );
        router.back();
      } catch (error) {
        setActionError(error instanceof Error ? error.message : t('scanDetail.saveFailed'));
      } finally {
        setSaving(false);
      }
    };

    if (duplicatesNeedingConfirm.length > 0) {
      const message = t('scanDetail.duplicateConfirm.message');
      if (Platform.OS === 'web') {
        if (window.confirm(message)) void proceed(true);
        return;
      }
      Alert.alert(t('scanDetail.duplicateConfirm.title'), message, [
        { text: t('common:actions.cancel'), style: 'cancel' },
        { text: t('scanDetail.duplicateConfirm.confirm'), onPress: () => void proceed(true) },
      ]);
      return;
    }

    await proceed(false);
  }, [scan, reviewableItems, drafts, fieldErrorsFor, activeMatchInputs, router, t]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface px-6">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body2" tone="muted" className="text-[14px]">
          {t('scanDetail.loading')}
        </AppText>
      </View>
    );
  }

  if (!scan) {
    return (
      <View className="flex-1 justify-center bg-surface px-5">
        <Card
          variant="outlined"
          className="w-full max-w-md items-center gap-3 self-center rounded-card p-6"
        >
          <IconBadge
            size={52}
            tone="brand"
            icon={
              <ScanLine
                size={iconSizes.md}
                color={theme.brand.dark}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
          <AppText variant="subtitle" tone="brandDark" className="text-center">
            {t('scanDetail.unavailable.title')}
          </AppText>
          <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
            {t('scanDetail.unavailable.message')}
          </Text>
          <Button
            label={t('common:actions.back')}
            variant="outline"
            size="md"
            className="mt-1 self-center"
            onPress={() => router.back()}
          />
        </Card>
      </View>
    );
  }

  if (!canCoordinate || (user?.userId && scan.coordinatorId !== user.userId)) {
    return (
      <View className="flex-1 justify-center bg-surface px-5">
        <Card
          variant="outlined"
          className="w-full max-w-md items-center gap-3 self-center rounded-card p-6"
        >
          <IconBadge
            size={52}
            tone="brand"
            icon={
              <ShieldAlert
                size={iconSizes.md}
                color={theme.brand.dark}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
          <AppText variant="subtitle" tone="brandDark" className="text-center">
            {t('scanDetail.restricted.title')}
          </AppText>
          <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
            {t('scanDetail.restricted.message')}
          </Text>
          <Button
            label={t('common:actions.back')}
            variant="outline"
            size="md"
            className="mt-1 self-center"
            onPress={() => router.back()}
          />
        </Card>
      </View>
    );
  }

  const isUnreadable = scan.processingStatus === 'COMPLETED' && scan.failureCode === 'UNREADABLE';
  const isError =
    scan.processingStatus === 'ERROR' ||
    (scan.failureCode === 'GROQ_ERROR' && scan.processingStatus !== 'COMPLETED');
  const isProcessing = ['PENDING', 'UPLOADING', 'UPLOADED', 'PROCESSING', 'EXTRACTING'].includes(
    scan.processingStatus,
  );
  const isReady =
    scan.processingStatus === 'COMPLETED' && !isUnreadable && reviewableItems.length > 0;
  const statusLabel = isUnreadable
    ? t('scan.unreadable')
    : (SCAN_STATUS_LABELS[scan.processingStatus] ?? SCAN_STATUS_LABELS.PENDING);
  const statusBadgeTone = badgeToneForScan(scan.processingStatus, isUnreadable, isError);

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="w-full max-w-3xl self-center gap-4 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.back')}
            hitSlop={8}
            onPress={() => router.back()}
            className="flex-row items-center gap-1.5 self-start rounded-pill py-1 pr-3 active:opacity-70"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] leading-[18px] text-brand-dark">
              {t('common:actions.back')}
            </Text>
          </Pressable>

          <View className="gap-2">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('scanDetail.title')}
            </AppText>
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge label={statusLabel} tone={statusBadgeTone} />
              {isReady ? (
                <Badge
                  label={t('history.pendingReview', { count: reviewableItems.length })}
                  tone="warning"
                />
              ) : null}
            </View>
          </View>
        </View>

        <NoticeBanner message={t('scan.reviewDisclaimer')} />

        {actionError ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <Text className="font-sans-medium text-[13px] leading-[18px] text-red-700">
              {actionError}
            </Text>
          </View>
        ) : null}

        {isProcessing ? (
          <Card variant="muted" className="items-center gap-3 rounded-card px-5 py-8">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
              {SCAN_STATUS_LABELS[scan.processingStatus]}
            </Text>
          </Card>
        ) : null}

        {isUnreadable || isError ? (
          <Card variant="outlined" className="gap-4 rounded-card p-5">
            <View className="flex-row items-start gap-3">
              <IconBadge
                size={40}
                tone="danger"
                className="shrink-0"
                icon={
                  <TriangleAlert
                    size={20}
                    color={theme.status.danger}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <View className="min-w-0 flex-1 gap-1">
                <AppText variant="subtitle" tone="ink">
                  {isUnreadable ? t('scanDetail.unreadableTitle') : t('scanDetail.errorTitle')}
                </AppText>
                <Text className="font-sans text-[14px] leading-[20px] text-ink-muted">
                  {isUnreadable
                    ? t('scan.unreadableMessage')
                    : (scan.failureMessage ?? t('scanDetail.errorMessage'))}
                </Text>
              </View>
            </View>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  label={t('scanDetail.discard')}
                  variant="danger"
                  size="md"
                  fullWidth
                  disabled={saving}
                  onPress={handleDiscard}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={t('common:actions.retry')}
                  variant="primary"
                  size="md"
                  fullWidth
                  disabled={saving}
                  onPress={() => void handleRetry()}
                />
              </View>
            </View>
          </Card>
        ) : null}

        {scan.processingStatus === 'COMPLETED' && !isUnreadable && reviewableItems.length === 0 ? (
          syncingItems ? (
            <Card variant="muted" className="items-center gap-3 rounded-card px-5 py-8">
              <ActivityIndicator color={theme.brand.primary} />
              <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                {t('scanDetail.loadingItems')}
              </Text>
            </Card>
          ) : (
            <Card variant="muted" className="items-center gap-3 rounded-card px-5 py-6">
              <IconBadge
                size={44}
                tone="neutral"
                className="bg-surface"
                icon={
                  <ClipboardList
                    size={20}
                    color={theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
                {t('scanDetail.noDrafts')}
              </Text>
              <Button
                label={t('scanDetail.closeScan')}
                variant="outline"
                size="md"
                disabled={saving}
                className="self-center"
                onPress={handleDiscard}
              />
            </Card>
          )
        ) : null}

        {isReady ? (
          <View className="gap-4">
            {reviewableItems.map((item) => {
              const draft = drafts[item.id];
              if (!draft) return null;
              const localDup = isDuplicateActivePrescription(activeMatchInputs, {
                medicationName: draft.payload.name ?? '',
                doseAmount: draft.payload.doseAmount ?? 0,
                doseUnit: draft.payload.doseUnit ?? '',
                frequencyHours: draft.payload.frequencyHours ?? 0,
              });
              return (
                <ScanItemReviewCard
                  key={item.id}
                  payload={draft.payload}
                  selected={draft.selected}
                  isDuplicate={item.status === 'DUPLICATE' || localDup}
                  showErrors={showErrors && draft.selected}
                  fieldErrors={fieldErrorsFor(draft.payload)}
                  onToggleSelected={() =>
                    setDrafts((prev) => ({
                      ...prev,
                      [item.id]: { ...draft, selected: !draft.selected },
                    }))
                  }
                  onChange={(payload) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [item.id]: { ...draft, payload },
                    }))
                  }
                />
              );
            })}
          </View>
        ) : null}

        {isReady ? (
          <View className="mt-1 flex-row gap-3">
            <View className="flex-1">
              <Button
                label={t('scanDetail.discardAll')}
                variant="outline"
                size="md"
                fullWidth
                disabled={saving || !allowed}
                onPress={handleDiscard}
              />
            </View>
            <View className="flex-1">
              <Button
                label={saving ? t('common:status.saving') : t('scanDetail.saveToEmar')}
                variant="primary"
                size="md"
                fullWidth
                loading={saving}
                disabled={saving || !allowed}
                onPress={() => void handleSave()}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
