import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import * as ImagePicker from 'expo-image-picker';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import ScanItemReviewCard from '@/components/screens/medication/scan/ScanItemReviewCard';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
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
  REVIEW_DISCLAIMER,
  SCAN_STATUS_LABELS,
  UNREADABLE_MESSAGE,
  isDuplicateActivePrescription,
  payloadToMedicationDraft,
  payloadToPrescriptionDraft,
  type PrescriptionScanPayload,
} from '@/domain/prescriptionScan';
import { retryPrescriptionScan } from '@/api/endpoints/prescriptionScans';
import { preparePrescriptionScanImage } from '@/services/prescriptionScanImagePrepare';
import { applyServerPrescriptionScanUpdate } from '@/services/prescriptionScanRealtime';
import { drainPrescriptionScanUploads } from '@/services/prescriptionScanUploadWorker';
import { runSyncSafe } from '@/services/syncService';

type ItemDraftState = {
  selected: boolean;
  payload: PrescriptionScanPayload;
  confirmDuplicate: boolean;
};

export default function PrescriptionScanDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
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

  const fieldErrorsFor = useCallback((payload: PrescriptionScanPayload) => {
    const medErrors = validateMedication(payloadToMedicationDraft(payload));
    if (!payload.format) {
      medErrors.format = 'Elige el formato del medicamento.';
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
  }, []);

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
            'Permiso necesario',
            source === 'camera'
              ? 'Activa el acceso a la cámara para volver a escanear.'
              : 'Activa el acceso a la galería para volver a escanear.',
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
        setActionError(
          error instanceof Error
            ? error.message
            : 'No se ha podido capturar la imagen. Inténtalo de nuevo.',
        );
      } finally {
        setSaving(false);
      }
    },
    [scan],
  );

  const handleRetry = useCallback(async () => {
    if (!scan) return;
    setActionError(null);

    const needsNewCapture =
      scan.failureCode === 'UNREADABLE' ||
      (scan.processingStatus === 'ERROR' &&
        !(scan.urlType === 'REMOTE' && scan.failureCode === 'GROQ_ERROR'));

    if (needsNewCapture) {
      Alert.alert('Nueva foto', 'Elige el origen de la foto para reintentar', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Galería', onPress: () => void pickRetryImage('library') },
        { text: 'Cámara', onPress: () => void pickRetryImage('camera') },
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
      setActionError(
        error instanceof Error ? error.message : 'No se ha podido reintentar. Inténtalo de nuevo.',
      );
    }
  }, [scan, pickRetryImage]);

  const handleDiscard = useCallback(() => {
    if (!scan) return;
    const run = async () => {
      setSaving(true);
      setActionError(null);
      try {
        await discardScanAndItems(scan, items);
        router.back();
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : 'No se ha podido descartar el escaneo.',
        );
      } finally {
        setSaving(false);
      }
    };

    const message = '¿Descartar este escaneo y todos sus borradores?';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) void run();
      return;
    }
    Alert.alert('Descartar escaneo', message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => void run() },
    ]);
  }, [scan, items, router]);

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
        setActionError('Completa los campos obligatorios marcados como «No detectado».');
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
        setActionError(
          error instanceof Error ? error.message : 'No se han podido guardar las pautas.',
        );
      } finally {
        setSaving(false);
      }
    };

    if (duplicatesNeedingConfirm.length > 0) {
      const message =
        'Ya existe una pauta activa para al menos un medicamento. ¿Crear pauta adicional?';
      if (Platform.OS === 'web') {
        if (window.confirm(message)) void proceed(true);
        return;
      }
      Alert.alert('Pauta duplicada', message, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Crear igual', onPress: () => void proceed(true) },
      ]);
      return;
    }

    await proceed(false);
  }, [scan, reviewableItems, drafts, fieldErrorsFor, activeMatchInputs, router]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Cargando escaneo…</Text>
      </View>
    );
  }

  if (!scan) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-base text-slate-600">
          Este escaneo ya no está disponible.
        </Text>
        <Pressable className={`mt-4 ${ui.secondaryButton}`} onPress={() => router.back()}>
          <Text className="font-semibold text-slate-800">Volver</Text>
        </Pressable>
      </View>
    );
  }

  if (!canCoordinate || (user?.userId && scan.coordinatorId !== user.userId)) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-base text-slate-600">
          Solo el familiar coordinador puede revisar escaneos de receta.
        </Text>
        <Pressable className={`mt-4 ${ui.secondaryButton}`} onPress={() => router.back()}>
          <Text className="font-semibold text-slate-800">Volver</Text>
        </Pressable>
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

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName={`${ui.content} pb-10`}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          className="mb-3 h-11 w-11 items-center justify-center rounded-xl bg-slate-100"
          onPress={() => router.back()}
        >
          <ArrowLeft color="#334155" size={20} />
        </Pressable>

        <ScreenHeading
          title="Revisión de receta"
          subtitle={SCAN_STATUS_LABELS[scan.processingStatus]}
        />

        <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Text className="text-sm font-semibold text-amber-950">{REVIEW_DISCLAIMER}</Text>
        </View>

        {actionError ? (
          <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {actionError}
          </Text>
        ) : null}

        {isProcessing ? (
          <View className="mt-8 items-center gap-3">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-center text-base text-slate-600">
              {SCAN_STATUS_LABELS[scan.processingStatus]}
            </Text>
          </View>
        ) : null}

        {isUnreadable || isError ? (
          <View className="mt-6 gap-3">
            <Text className="text-base text-slate-700">
              {isUnreadable
                ? UNREADABLE_MESSAGE
                : (scan.failureMessage ?? 'Ha fallado el procesamiento. Puedes reintentarlo.')}
            </Text>
            <View className="flex-row gap-3">
              <Pressable
                className={`flex-1 ${ui.secondaryButton}`}
                disabled={saving}
                onPress={handleDiscard}
              >
                <Text className="font-semibold text-slate-800">Descartar</Text>
              </Pressable>
              <Pressable
                className={`flex-1 ${ui.primaryButton}`}
                disabled={saving}
                onPress={() => void handleRetry()}
              >
                <Text className={ui.buttonText}>Reintentar</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {scan.processingStatus === 'COMPLETED' && !isUnreadable && reviewableItems.length === 0 ? (
          syncingItems ? (
            <View className="mt-8 items-center gap-3">
              <ActivityIndicator color={colors.primary} />
              <Text className="text-center text-base text-slate-600">
                Cargando medicamentos detectados…
              </Text>
            </View>
          ) : (
            <View className="mt-6 gap-3">
              <Text className="text-base text-slate-600">
                No hay borradores pendientes de revisar.
              </Text>
              <Pressable className={ui.secondaryButton} disabled={saving} onPress={handleDiscard}>
                <Text className="font-semibold text-slate-800">Cerrar escaneo</Text>
              </Pressable>
            </View>
          )
        ) : null}

        {isReady
          ? reviewableItems.map((item) => {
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
            })
          : null}

        {isReady ? (
          <View className="mt-2 flex-row gap-3">
            <Pressable
              className={`flex-1 ${ui.secondaryButton}`}
              disabled={saving || !allowed}
              onPress={handleDiscard}
            >
              <Text className="font-semibold text-slate-800">Descartar todo</Text>
            </Pressable>
            <Pressable
              className={`flex-1 ${ui.primaryButton}`}
              disabled={saving || !allowed}
              onPress={() => void handleSave()}
            >
              <Text className={ui.buttonText}>{saving ? 'Guardando…' : 'Guardar en eMAR'}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
