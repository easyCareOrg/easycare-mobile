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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Q } from '@nozbe/watermelondb';
import * as ImagePicker from 'expo-image-picker';
import { AlertCircle, Pencil, Plus, RefreshCw, Trash2, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AccordionCard,
  AppText,
  Badge,
  Button,
  Card,
  CheckCircle,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  NoticeBanner,
  SectionHeader,
  StatTile,
  SuccessToast,
} from '@/components/ds';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { FORMAT_LABELS, type MedicationFormat } from '@/constants/medication';
import { database } from '@/database';
import { newUuid } from '@/database/ids';
import type { Medication, Prescription } from '@/database/models';
import {
  createMedication,
  createPrescription,
  deletePrescription,
  updatePrescription,
} from '@/database/repositories/medications';
import { createPrescriptionScan } from '@/database/repositories/prescriptionScans';
import { DOSE_STATUS_LABELS, displayReason } from '@/domain/emar';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText, type MedicationDraft, type PrescriptionDraft } from '@/domain/medication';
import { parseList } from '@/domain/textList';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useDoseRecording } from '@/hooks/useDoseRecording';
import { useTodayDoses, type Dose } from '@/hooks/useTodayDoses';
import { preparePrescriptionScanImage } from '@/services/prescriptionScanImagePrepare';
import { drainPrescriptionScanUploads } from '@/services/prescriptionScanUploadWorker';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import { formatTime } from '@/utils/time';
import { DoseRecordSheet } from './DoseRecordSheet';
import { HealthHistoryActionsSheet } from './HealthHistoryActionsSheet';
import { HealthHistorySection } from './HealthHistorySection';
import { MedicationFormSheet, type MedicationSubmitAction } from './MedicationFormSheet';
import { PrescriptionFormSheet } from './PrescriptionFormSheet';

type Props = {
  canCoordinate: boolean;
  canCaregive: boolean;
};

type FormSheet =
  | { kind: 'medication' }
  | { kind: 'prescription'; medicationId: string | null; prescription: Prescription | null }
  | null;

type Loaded<T> = { elderlyId: string; records: T[] };

const MEDICATION_COLUMNS = ['name', 'active_ingredient', 'format'];
const PRESCRIPTION_COLUMNS = [
  'medication_id',
  'dose_amount',
  'dose_unit',
  'frequency_hours',
  'intake_time',
  'start_date',
  'end_date',
  'instructions',
];

function saveErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? `No se ha podido guardar: ${error.message} Tus datos siguen aquí, inténtalo de nuevo.`
    : 'No se ha podido guardar. Tus datos siguen aquí, inténtalo de nuevo.';
}

function confirmDelete(name: string, onConfirm: () => void) {
  const message = `¿Quieres eliminar la pauta de «${name}»?`;
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert('Eliminar pauta', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

function formatLabelForMedication(format: string | null | undefined): string | null {
  if (!format) {
    return null;
  }
  if (format in FORMAT_LABELS) {
    return FORMAT_LABELS[format as MedicationFormat];
  }
  return format;
}

function buildMetadataParts(
  format: string | null | undefined,
  doseAmount: number,
  doseUnit: string,
  frequencyHours: number,
  timeLabel: string,
): string[] {
  const parts: string[] = [];
  const formatLabel = formatLabelForMedication(format);
  if (formatLabel) {
    parts.push(formatLabel);
  }
  parts.push(formatDoseText(doseAmount, doseUnit));
  if (frequencyHours > 0) {
    parts.push(`Cada ${frequencyHours}h`);
  }
  if (timeLabel) {
    parts.push(timeLabel);
  }
  return parts;
}

function MetadataPipeRow({ parts }: { parts: string[] }) {
  return (
    <View className="flex-row flex-wrap items-center gap-y-1">
      {parts.map((part, partIndex) => (
        <View key={`${part}-${partIndex}`} className="flex-row items-center">
          {partIndex > 0 ? <View className="mx-2 h-3 w-px bg-brand-border" /> : null}
          <Text className="font-sans text-[11px] leading-[15px] text-ink">{part}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Pantalla unificada de Salud (Figma `Salud COORDINADOR 7` & `salud CUIDADOR 11`):
 * - Solo Coordinador: paleta azul, contadores del día, gestión de pautas y medicamentos,
 *   e Historial médico completo (Documentación, Recetas médicas, Informes médicos).
 * - Solo Cuidador: paleta morada, contadores del día, registro eMAR de tomas de hoy,
 *   e Historial médico de solo lectura (Documentación).
 * - Rol combinado (`canCoordinate && canCaregive`): vista aditiva en una sola pantalla
 *   que suma check de toma + edición de pauta sin duplicar secciones ni alternar pestañas.
 */
export default function AdditiveHealthScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const sync = useSyncStatus();
  const { doseKey } = useLocalSearchParams<{ doseKey?: string }>();

  const isDualRole = canCoordinate && canCaregive;
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const userId = user?.userId ?? null;

  const { activeElderly, activeElderlyId, isLoading: elderlyLoading } = useAvailableElderlies();
  const {
    dosesByElderly,
    isLoading: dosesLoading,
    error: dosesError,
    retry: retryDoses,
    madridToday,
  } = useTodayDoses(activeElderlyId);

  const [loadedMedications, setLoadedMedications] = useState<Loaded<Medication> | null>(null);
  const [loadedPrescriptions, setLoadedPrescriptions] = useState<Loaded<Prescription> | null>(null);

  const [sheet, setSheet] = useState<FormSheet>(null);
  const [isSavingSheet, setSavingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isScanning, setScanning] = useState(false);
  const [historyActionsOpen, setHistoryActionsOpen] = useState(false);
  const [elderlyModalOpen, setElderlyModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  // Un id por formulario abierto: si se reintenta el guardado, no se duplica el registro.
  const operationId = useRef(newUuid());

  useEffect(() => {
    if (!canCoordinate || !activeElderlyId) {
      return undefined;
    }

    const medSub = database
      .get<Medication>('medications')
      .query(Q.where('elderly_id', activeElderlyId), Q.sortBy('name', Q.asc))
      .observeWithColumns(MEDICATION_COLUMNS)
      .subscribe({
        next: (records) => setLoadedMedications({ elderlyId: activeElderlyId, records }),
        error: () => setLoadedMedications({ elderlyId: activeElderlyId, records: [] }),
      });

    const rxSub = database
      .get<Prescription>('prescriptions')
      .query(Q.where('elderly_id', activeElderlyId), Q.sortBy('intake_time', Q.asc))
      .observeWithColumns(PRESCRIPTION_COLUMNS)
      .subscribe({
        next: (records) => setLoadedPrescriptions({ elderlyId: activeElderlyId, records }),
        error: () => setLoadedPrescriptions({ elderlyId: activeElderlyId, records: [] }),
      });

    return () => {
      medSub.unsubscribe();
      rxSub.unsubscribe();
    };
  }, [canCoordinate, activeElderlyId]);

  const medications = useMemo(
    () =>
      activeElderlyId && loadedMedications?.elderlyId === activeElderlyId
        ? loadedMedications.records
        : [],
    [activeElderlyId, loadedMedications],
  );

  const prescriptions = useMemo(
    () =>
      activeElderlyId && loadedPrescriptions?.elderlyId === activeElderlyId
        ? loadedPrescriptions.records
        : [],
    [activeElderlyId, loadedPrescriptions],
  );

  const medicationById = useMemo(
    () => new Map(medications.map((medication) => [medication.id, medication])),
    [medications],
  );

  const doses = useMemo(
    () => (activeElderlyId ? (dosesByElderly.get(activeElderlyId) ?? []) : []),
    [activeElderlyId, dosesByElderly],
  );

  const dosesByPrescriptionId = useMemo(() => {
    const map = new Map<string, Dose[]>();
    for (const dose of doses) {
      const list = map.get(dose.prescription.id) ?? [];
      list.push(dose);
      map.set(dose.prescription.id, list);
    }
    return map;
  }, [doses]);

  const prescriptionsWithoutTodayDose = useMemo(
    () => prescriptions.filter((prescription) => !dosesByPrescriptionId.has(prescription.id)),
    [prescriptions, dosesByPrescriptionId],
  );

  const handleDoseRecorded = useCallback((message: string) => {
    setToast(message);
  }, []);

  const handleAlreadyRecorded = useCallback((message: string) => {
    setNotice(message);
  }, []);

  const {
    activeDose,
    isSaving: isSavingDose,
    errorMessage: doseErrorMessage,
    openDoseSheet,
    closeDoseSheet,
    submitDose,
    notifyAlreadyRecorded,
  } = useDoseRecording({
    caregiverId: userId,
    elderlyId: activeElderlyId,
    madridToday,
    onRecorded: handleDoseRecorded,
    onAlreadyRecorded: handleAlreadyRecorded,
  });

  const openDose = useCallback(
    (dose: Dose) => {
      setNotice(null);
      openDoseSheet(dose);
    },
    [openDoseSheet],
  );

  // Deep link desde recordatorio local (`easycare://medication?doseKey=...`).
  useEffect(() => {
    if (!canCaregive || !doseKey || typeof doseKey !== 'string') {
      return;
    }
    const all = Array.from(dosesByElderly.values()).flat();
    const match = all.find((dose) => `${dose.prescription.id}:${dose.scheduledTime}` === doseKey);
    if (!match || match.status !== 'PENDING') {
      return;
    }
    const timeoutId = setTimeout(() => {
      openDose(match);
      router.setParams({ doseKey: undefined });
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [canCaregive, doseKey, dosesByElderly, openDose, router]);

  const pickScanImage = useCallback(
    async (source: 'library' | 'camera') => {
      if (!userId || !canCoordinate || !activeElderlyId || isScanning) {
        return;
      }
      setScanning(true);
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
              ? 'Activa el acceso a la cámara para escanear recetas.'
              : 'Activa el acceso a la galería para escanear recetas.',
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
        const scanId = newUuid();
        await createPrescriptionScan({
          id: scanId,
          elderlyId: activeElderlyId,
          coordinatorId: userId,
          localUri: prepared,
        });
        void drainPrescriptionScanUploads();
        router.push(`/prescription-scan-detail?id=${encodeURIComponent(scanId)}` as Href);
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : 'No se ha podido capturar la imagen. Inténtalo de nuevo.',
        );
      } finally {
        setScanning(false);
      }
    },
    [userId, canCoordinate, activeElderlyId, isScanning, router],
  );

  const handleScanPrescription = useCallback(() => {
    if (!canCoordinate) {
      return;
    }
    Alert.alert('Escanear receta', 'Elige el origen de la foto', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Galería', onPress: () => void pickScanImage('library') },
      { text: 'Cámara', onPress: () => void pickScanImage('camera') },
    ]);
  }, [canCoordinate, pickScanImage]);

  function openFormSheet(next: Exclude<FormSheet, null>) {
    operationId.current = newUuid();
    setSheetError(null);
    setActionError(null);
    setSheet(next);
  }

  function closeFormSheet() {
    if (!isSavingSheet) {
      setSheet(null);
    }
  }

  async function submitMedication(draft: MedicationDraft, action: MedicationSubmitAction) {
    if (!activeElderlyId) {
      return;
    }
    setSavingSheet(true);
    setSheetError(null);
    try {
      const medication = await createMedication(operationId.current, activeElderlyId, draft);
      void runSyncSafe();
      if (action === 'saveAndPrescribe') {
        openFormSheet({ kind: 'prescription', medicationId: medication.id, prescription: null });
      } else {
        setSheet(null);
        setToast('Medicamento añadido.');
      }
    } catch (error) {
      setSheetError(saveErrorMessage(error));
    } finally {
      setSavingSheet(false);
    }
  }

  async function submitPrescription(draft: PrescriptionDraft) {
    if (sheet?.kind !== 'prescription' || !activeElderlyId) {
      return;
    }
    setSavingSheet(true);
    setSheetError(null);
    try {
      if (sheet.prescription) {
        await updatePrescription(sheet.prescription, draft);
        setToast('Pauta médica actualizada.');
      } else {
        await createPrescription(operationId.current, activeElderlyId, draft);
        setToast('Pauta médica añadida.');
      }
      void runSyncSafe();
      setSheet(null);
    } catch (error) {
      setSheetError(saveErrorMessage(error));
    } finally {
      setSavingSheet(false);
    }
  }

  function removePrescription(prescription: Prescription) {
    const name = medicationById.get(prescription.medicationId)?.name ?? 'este medicamento';
    confirmDelete(name, () => {
      setActionError(null);
      deletePrescription(prescription)
        .then(() => {
          setToast('Pauta médica eliminada.');
          void runSyncSafe();
        })
        .catch(() => setActionError('No se ha podido eliminar la pauta. Inténtalo de nuevo.'));
    });
  }

  function retryAll() {
    retryDoses();
    void sync.retry();
  }

  const administered = doses.filter((dose) => dose.status === 'ADMINISTERED').length;
  const pending = doses.filter((dose) => dose.status === 'PENDING').length;
  const allergiesCount = parseList(activeElderly?.allergies).length;
  const loadingPrescriptions =
    canCoordinate &&
    Boolean(activeElderlyId) &&
    (loadedMedications?.elderlyId !== activeElderlyId ||
      loadedPrescriptions?.elderlyId !== activeElderlyId);
  const isLoading = elderlyLoading || dosesLoading || loadingPrescriptions;

  function renderEditIconButton(prescription: Prescription, medName: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Editar pauta de ${medName}`}
        hitSlop={8}
        onPress={(event) => {
          event.stopPropagation?.();
          openFormSheet({ kind: 'prescription', medicationId: null, prescription });
        }}
        className="h-7 w-7 items-center justify-center rounded-full active:opacity-65"
      >
        <Pencil size={16} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
      </Pressable>
    );
  }

  function renderDoseAccordion(dose: Dose, index: number) {
    const { prescription, medication, status, log } = dose;
    const medName = medication?.name ?? 'Medicamento no disponible';
    const scheduledLabel = formatMadridTime(dose.scheduledTime);
    const administeredAt = log?.administeredAt
      ? formatMadridTime(log.administeredAt.getTime())
      : null;
    const exceptionReason = displayReason(log?.exceptionReason ?? null)?.trim() || null;
    const instructions = prescription.instructions?.trim() || null;
    const isAdministered = status === 'ADMINISTERED';
    const isPending = status === 'PENDING';
    const isException = status === 'OMITTED' || status === 'REFUSED';
    const samePrescriptionCount = dosesByPrescriptionId.get(prescription.id)?.length ?? 1;

    const metadataParts = buildMetadataParts(
      medication?.format,
      prescription.doseAmount,
      prescription.doseUnit,
      prescription.frequencyHours,
      scheduledLabel,
    );

    const leadingControl = isException ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${medName}, ${DOSE_STATUS_LABELS[status]}. Ver detalle del registro`}
        hitSlop={8}
        onPress={(event) => {
          event.stopPropagation?.();
          notifyAlreadyRecorded(dose);
        }}
        className="items-center justify-center"
      >
        <AlertCircle size={22} color={palette.status.danger} strokeWidth={iconStrokes.regular} />
      </Pressable>
    ) : (
      <CheckCircle
        checked={isAdministered}
        size={22}
        accessibilityLabel={
          isPending
            ? `Registrar administración de ${medName} de las ${scheduledLabel}`
            : `${medName} ya registrada como ${DOSE_STATUS_LABELS[status]}`
        }
        onToggle={(event) => {
          event.stopPropagation?.();
          if (isPending) {
            openDose(dose);
          } else {
            notifyAlreadyRecorded(dose);
          }
        }}
      />
    );

    return (
      <AccordionCard
        key={dose.key}
        title={medName}
        leading={leadingControl}
        trailingText={samePrescriptionCount > 1 ? scheduledLabel : undefined}
        trailingAction={canCoordinate ? renderEditIconButton(prescription, medName) : undefined}
        defaultExpanded={index === 0}
        dualRole={isDualRole}
        accessibilityLabel={`${medName}, ${formatDoseText(prescription.doseAmount, prescription.doseUnit)}, prevista a las ${scheduledLabel}, ${DOSE_STATUS_LABELS[status]}`}
      >
        <MetadataPipeRow parts={metadataParts} />

        {medication?.activeIngredient ? (
          <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
            Principio activo: {medication.activeIngredient}
          </Text>
        ) : null}

        {isAdministered && administeredAt ? (
          <Badge label={`Tomado · ${administeredAt}`} tone="brand" />
        ) : isException ? (
          <Badge label={DOSE_STATUS_LABELS[status]} tone="danger" />
        ) : null}

        {exceptionReason ? <NoticeBanner message={exceptionReason} /> : null}
        {instructions ? <NoticeBanner message={instructions} /> : null}

        {isPending || canCoordinate ? (
          <View className="mt-1 flex-row flex-wrap items-center gap-2">
            {isPending ? (
              <Button
                label="Registrar toma"
                accessibilityLabel={`Registrar administración de ${medName}`}
                variant="primary"
                size="sm"
                className="grow"
                onPress={() => openDose(dose)}
              />
            ) : null}
            {canCoordinate ? (
              <>
                <Button
                  label="Editar"
                  variant="outline"
                  size="sm"
                  className="grow"
                  leftIcon={
                    <Pencil size={14} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                  }
                  onPress={() =>
                    openFormSheet({ kind: 'prescription', medicationId: null, prescription })
                  }
                />
                <Button
                  label="Eliminar"
                  variant="danger"
                  size="sm"
                  className="grow"
                  leftIcon={
                    <Trash2
                      size={14}
                      color={theme.status.danger}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                  onPress={() => removePrescription(prescription)}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </AccordionCard>
    );
  }

  function renderPrescriptionAccordion(
    prescription: Prescription,
    index: number,
    expandFirst: boolean,
  ) {
    const medication = medicationById.get(prescription.medicationId);
    const medName = medication?.name ?? 'Medicamento no disponible';
    const timeLabel = formatTime(prescription.intakeTime);
    const instructions = prescription.instructions?.trim() || null;

    const todayPrescriptionDoses = dosesByPrescriptionId.get(prescription.id) ?? [];
    const exceptionDoses = todayPrescriptionDoses.filter(
      (dose) => dose.status === 'OMITTED' || dose.status === 'REFUSED',
    );
    const firstExceptionReason = exceptionDoses
      .map((dose) => displayReason(dose.log?.exceptionReason ?? null)?.trim())
      .find((reason): reason is string => Boolean(reason));

    const metadataParts = buildMetadataParts(
      medication?.format,
      prescription.doseAmount,
      prescription.doseUnit,
      prescription.frequencyHours,
      timeLabel,
    );

    return (
      <AccordionCard
        key={prescription.id}
        title={medName}
        trailingAction={renderEditIconButton(prescription, medName)}
        defaultExpanded={expandFirst && index === 0}
        dualRole={isDualRole}
        accessibilityLabel={`${medName}, ${formatDoseText(prescription.doseAmount, prescription.doseUnit)}, cada ${prescription.frequencyHours} horas, a las ${timeLabel}`}
      >
        <MetadataPipeRow parts={metadataParts} />

        {medication?.activeIngredient ? (
          <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
            Principio activo: {medication.activeIngredient}
          </Text>
        ) : null}

        {exceptionDoses.length > 0 ? (
          <Badge label={DOSE_STATUS_LABELS[exceptionDoses[0].status]} tone="danger" />
        ) : null}

        {firstExceptionReason ? <NoticeBanner message={firstExceptionReason} /> : null}
        {instructions ? <NoticeBanner message={instructions} /> : null}

        <View className="mt-1 flex-row gap-2">
          <Button
            label="Editar pauta"
            variant="outline"
            size="sm"
            className="flex-1"
            leftIcon={
              <Pencil size={14} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
            }
            onPress={() =>
              openFormSheet({ kind: 'prescription', medicationId: null, prescription })
            }
          />
          <Button
            label="Eliminar"
            variant="danger"
            size="sm"
            className="flex-1"
            leftIcon={
              <Trash2 size={14} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            }
            onPress={() => removePrescription(prescription)}
          />
        </View>
      </AccordionCard>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-5"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <AppText variant="title" tone="brandDark" accessibilityRole="header">
          Salud
        </AppText>

        {offline ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-start gap-2.5 rounded-compact border border-brand-border bg-card-gray px-3.5 py-3"
          >
            <WifiOff
              color={theme.neutral.muted}
              size={18}
              strokeWidth={iconStrokes.regular}
              style={{ marginTop: 1 }}
            />
            <Text className="flex-1 font-sans text-[12px] leading-[18px] text-ink">
              {canCaregive
                ? 'Sin conexión. Puedes consultar lo ya descargado y registrar tomas; se enviarán al recuperar la red.'
                : 'Sin conexión. Puedes consultar y gestionar pautas guardadas; se sincronizarán al recuperar la red.'}
            </Text>
          </View>
        ) : null}

        {isLoading ? (
          <View className="items-center gap-2.5 py-12">
            <ActivityIndicator color={theme.brand.primary} />
            <AppText variant="body2" tone="muted">
              Cargando salud…
            </AppText>
          </View>
        ) : !activeElderly || !activeElderlyId ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.card}
            className="p-5"
            style={{ borderWidth: 1.5, borderColor: palette.coordinator.border }}
          >
            <View className="gap-1.5" style={{ position: 'relative', zIndex: 1 }}>
              <AppText variant="subtitle" tone="ink" accessibilityRole="header">
                Sin persona mayor asignada
              </AppText>
              <AppText variant="body2" tone="muted">
                {canCoordinate
                  ? 'Todavía no hay adultos mayores en tu círculo. Aparecerán aquí cuando se sincronicen.'
                  : 'No tienes ninguna persona mayor asignada en este dispositivo.'}
              </AppText>
            </View>
          </DualRoleGradientSurface>
        ) : (
          <>
            {/* Sección 1: Pautas Médicas */}
            <View className="gap-4">
              <SectionHeader title="Pautas Médicas" />

              <View className="flex-row gap-3">
                <StatTile
                  value={administered}
                  label="Tomadas"
                  dualRole={isDualRole}
                  className="flex-1"
                />
                <StatTile
                  value={pending}
                  label="Pendientes"
                  dualRole={isDualRole}
                  className="flex-1"
                />
                <StatTile
                  value={doses.length}
                  label="Total"
                  dualRole={isDualRole}
                  className="flex-1"
                />
              </View>

              {canCoordinate ? (
                <View className="flex-row flex-wrap items-center gap-2.5">
                  <Button
                    label="Registrar nueva medicación"
                    variant="brand"
                    size="sm"
                    rightIcon={
                      <Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                    }
                    onPress={() =>
                      openFormSheet({
                        kind: 'prescription',
                        medicationId: null,
                        prescription: null,
                      })
                    }
                  />
                  <Button
                    label="Medicamento"
                    accessibilityLabel="Nuevo medicamento"
                    variant="outline"
                    size="sm"
                    leftIcon={
                      <Plus size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                    }
                    onPress={() => openFormSheet({ kind: 'medication' })}
                  />
                </View>
              ) : null}

              {notice ? (
                <View accessibilityLiveRegion="polite">
                  <NoticeBanner message={notice} />
                </View>
              ) : null}

              {actionError ? (
                <View
                  accessibilityRole="alert"
                  className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
                >
                  <AppText variant="body2" tone="danger">
                    {actionError}
                  </AppText>
                </View>
              ) : null}

              {dosesError ? (
                <View className="gap-3 rounded-card border border-red-200 bg-red-50 p-4">
                  <AppText variant="body2" tone="danger" accessibilityRole="alert">
                    {dosesError}
                  </AppText>
                  <Button
                    label="Reintentar"
                    variant="outline"
                    size="sm"
                    leftIcon={
                      <RefreshCw
                        size={14}
                        color={theme.status.danger}
                        strokeWidth={iconStrokes.regular}
                      />
                    }
                    onPress={retryAll}
                  />
                </View>
              ) : canCaregive ? (
                <>
                  {doses.length === 0 ? (
                    <Card variant="muted" className="px-4 py-4">
                      <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
                        Hoy no hay tomas programadas.
                      </Text>
                    </Card>
                  ) : (
                    <View className="gap-3">
                      {doses.map((dose, index) => renderDoseAccordion(dose, index))}
                    </View>
                  )}

                  {canCoordinate && prescriptionsWithoutTodayDose.length > 0 ? (
                    <View className="gap-3 pt-2">
                      <Text className="font-sans-medium text-[13px] leading-[18px] text-ink-muted">
                        Otras pautas configuradas
                      </Text>
                      {prescriptionsWithoutTodayDose.map((prescription, index) =>
                        renderPrescriptionAccordion(prescription, index, false),
                      )}
                    </View>
                  ) : null}
                </>
              ) : prescriptions.length === 0 ? (
                <Card variant="muted" className="px-4 py-4">
                  <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">
                    Este adulto mayor todavía no tiene pautas médicas.
                  </Text>
                </Card>
              ) : (
                <View className="gap-3">
                  {prescriptions.map((prescription, index) =>
                    renderPrescriptionAccordion(prescription, index, true),
                  )}
                </View>
              )}
            </View>

            {/* Sección 2: Historial médico */}
            <HealthHistorySection
              elderlyId={activeElderlyId}
              canCoordinate={canCoordinate}
              isDualRole={isDualRole}
              allergiesCount={allergiesCount}
              isScanning={isScanning}
              onOpenHistoryActions={() => setHistoryActionsOpen(true)}
              onScanPrescription={handleScanPrescription}
              onOpenEmergencyCard={() => router.push('/emergency-card' as Href)}
              onOpenWeeklyReports={(autoGenerate) =>
                router.push((autoGenerate ? '/weekly-report?generate=1' : '/weekly-report') as Href)
              }
              onToast={setToast}
            />
          </>
        )}
      </ScrollView>

      {canCaregive && activeDose ? (
        <DoseRecordSheet
          dose={activeDose}
          errorMessage={doseErrorMessage}
          isSaving={isSavingDose}
          onClose={closeDoseSheet}
          onSubmit={submitDose}
        />
      ) : null}

      {canCoordinate && sheet?.kind === 'medication' ? (
        <MedicationFormSheet
          errorMessage={sheetError}
          isSaving={isSavingSheet}
          onClose={closeFormSheet}
          onSubmit={submitMedication}
        />
      ) : null}

      {canCoordinate && sheet?.kind === 'prescription' ? (
        <PrescriptionFormSheet
          errorMessage={sheetError}
          initialMedicationId={sheet.medicationId}
          isSaving={isSavingSheet}
          medications={medications}
          onClose={closeFormSheet}
          onCreateMedication={() => openFormSheet({ kind: 'medication' })}
          onSubmit={submitPrescription}
          prescription={sheet.prescription}
        />
      ) : null}

      {canCoordinate ? (
        <>
          <HealthHistoryActionsSheet
            visible={historyActionsOpen}
            isScanning={isScanning}
            onScanPrescription={handleScanPrescription}
            onGenerateWeeklyReport={() => router.push('/weekly-report?generate=1' as Href)}
            onEditElderlyMedical={() => setElderlyModalOpen(true)}
            onOpenEmergencyCard={() => router.push('/emergency-card' as Href)}
            onClose={() => setHistoryActionsOpen(false)}
          />

          <ElderlyFormModal
            visible={elderlyModalOpen}
            mode="edit"
            elderly={activeElderly}
            onSaved={() => setToast('Ficha médica actualizada.')}
            onClose={() => setElderlyModalOpen(false)}
          />
        </>
      ) : null}
    </View>
  );
}
