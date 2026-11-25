import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import withObservables from '@nozbe/with-observables';
import { Q } from '@nozbe/watermelondb';
import { useRouter, type Href } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Plus, ScanLine } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { ui } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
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
import type { MedicationDraft, PrescriptionDraft } from '@/domain/medication';
import { preparePrescriptionScanImage } from '@/services/prescriptionScanImagePrepare';
import { drainPrescriptionScanUploads } from '@/services/prescriptionScanUploadWorker';
import { runSyncSafe } from '@/services/syncService';
import MedicationList from './MedicationList';
import { MedicationFormSheet, type MedicationSubmitAction } from './MedicationFormSheet';
import { PrescriptionFormSheet } from './PrescriptionFormSheet';
import PrescriptionScanQueue from './scan/PrescriptionScanQueue';

type Sheet =
  | { kind: 'medication' }
  | { kind: 'prescription'; medicationId: string | null; prescription: Prescription | null }
  | null;

type Props = {
  elderlyId: string;
  medications: Medication[];
  /** Selector de adulto mayor, que se muestra entre la cabecera y las pautas. */
  children?: ReactNode;
};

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

function MedicationPanel({ elderlyId, medications, children }: Props) {
  const router = useRouter();
  const { user } = useAuth();
  const { canCoordinate } = useCurrentElderlyPermissions();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [isSaving, setSaving] = useState(false);
  const [isScanning, setScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Un id por formulario abierto: si se reintenta el guardado, no se duplica el registro.
  const operationId = useRef(newUuid());

  const userId = user?.userId;

  const pickScanImage = useCallback(
    async (source: 'library' | 'camera') => {
      if (!userId || !canCoordinate || isScanning) {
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
          elderlyId,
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
    [userId, canCoordinate, isScanning, elderlyId, router],
  );

  const onScanPrescription = useCallback(() => {
    if (!canCoordinate) {
      return;
    }
    Alert.alert('Escanear receta', 'Elige el origen de la foto', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Galería', onPress: () => void pickScanImage('library') },
      { text: 'Cámara', onPress: () => void pickScanImage('camera') },
    ]);
  }, [canCoordinate, pickScanImage]);

  function open(next: Exclude<Sheet, null>) {
    operationId.current = newUuid();
    setErrorMessage(null);
    setActionError(null);
    setSheet(next);
  }

  function close() {
    if (!isSaving) {
      setSheet(null);
    }
  }

  async function submitMedication(draft: MedicationDraft, action: MedicationSubmitAction) {
    setSaving(true);
    setErrorMessage(null);
    try {
      const medication = await createMedication(operationId.current, elderlyId, draft);
      void runSyncSafe();
      if (action === 'saveAndPrescribe') {
        open({ kind: 'prescription', medicationId: medication.id, prescription: null });
      } else {
        setSheet(null);
      }
    } catch (error) {
      setErrorMessage(saveErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function submitPrescription(draft: PrescriptionDraft) {
    if (sheet?.kind !== 'prescription') {
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      if (sheet.prescription) {
        await updatePrescription(sheet.prescription, draft);
      } else {
        await createPrescription(operationId.current, elderlyId, draft);
      }
      void runSyncSafe();
      setSheet(null);
    } catch (error) {
      setErrorMessage(saveErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function removePrescription(prescription: Prescription) {
    const name =
      medications.find((medication) => medication.id === prescription.medicationId)?.name ??
      'este medicamento';
    confirmDelete(name, () => {
      setActionError(null);
      deletePrescription(prescription)
        .then(() => runSyncSafe())
        .catch(() => setActionError('No se ha podido eliminar la pauta. Inténtalo de nuevo.'));
    });
  }

  return (
    <View>
      <ScreenHeading
        title="Medicación"
        subtitle="Medicamentos y pautas de cada adulto mayor."
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nuevo medicamento"
            className={ui.secondaryButton}
            onPress={() => open({ kind: 'medication' })}
          >
            <Plus color="#0f172a" size={18} strokeWidth={2.5} />
            <Text className="text-base font-semibold text-slate-700">Med</Text>
          </Pressable>
        }
      />

      <View className="mt-4">{children}</View>

      <View className="flex-row gap-3">
        <Pressable
          accessibilityRole="button"
          className={`flex-1 ${ui.primaryButton}`}
          onPress={() => open({ kind: 'prescription', medicationId: null, prescription: null })}
        >
          <Plus color="#ffffff" size={18} strokeWidth={2.5} />
          <Text className={ui.buttonText}>Nueva pauta</Text>
        </Pressable>
        {canCoordinate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escanear receta"
            className={`flex-1 ${ui.secondaryButton}`}
            disabled={isScanning}
            onPress={onScanPrescription}
          >
            <ScanLine color="#0f172a" size={18} strokeWidth={2.5} />
            <Text className="text-base font-semibold text-slate-700">
              {isScanning ? 'Escaneando…' : 'Escanear'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <PrescriptionScanQueue elderlyId={elderlyId} />

      <Text className={`mb-3 mt-6 ${ui.sectionTitle}`}>Pautas médicas</Text>
      {actionError ? (
        <Text className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </Text>
      ) : null}
      <MedicationList
        elderlyId={elderlyId}
        onDelete={removePrescription}
        onEdit={(prescription: Prescription) =>
          open({ kind: 'prescription', medicationId: null, prescription })
        }
      />

      {sheet?.kind === 'medication' ? (
        <MedicationFormSheet
          errorMessage={errorMessage}
          isSaving={isSaving}
          onClose={close}
          onSubmit={submitMedication}
        />
      ) : null}
      {sheet?.kind === 'prescription' ? (
        <PrescriptionFormSheet
          errorMessage={errorMessage}
          initialMedicationId={sheet.medicationId}
          isSaving={isSaving}
          medications={medications}
          onClose={close}
          onSubmit={submitPrescription}
          prescription={sheet.prescription}
        />
      ) : null}
    </View>
  );
}

const enhance = withObservables(['elderlyId'], ({ elderlyId }: { elderlyId: string }) => ({
  medications: database
    .get<Medication>('medications')
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('name', Q.asc))
    .observe(),
}));

export default enhance(MedicationPanel);
