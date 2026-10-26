import { useRef, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import withObservables from '@nozbe/with-observables';
import { Q } from '@nozbe/watermelondb';
import { Plus } from 'lucide-react-native';
import { database } from '@/database';
import { newUuid } from '@/database/ids';
import type { Medication, Prescription } from '@/database/models';
import {
  createMedication,
  createPrescription,
  deletePrescription,
  updatePrescription,
} from '@/database/repositories/medications';
import type { MedicationDraft, PrescriptionDraft } from '@/domain/medication';
import { runSyncSafe } from '@/services/syncService';
import MedicationList from './MedicationList';
import { MedicationFormSheet, type MedicationSubmitAction } from './MedicationFormSheet';
import { PrescriptionFormSheet } from './PrescriptionFormSheet';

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
  const [sheet, setSheet] = useState<Sheet>(null);
  const [isSaving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Un id por formulario abierto: si se reintenta el guardado, no se duplica el registro.
  const operationId = useRef(newUuid());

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
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Text className="text-2xl font-extrabold text-slate-900">Medicación</Text>
          <Text className="mt-1 text-base text-slate-500">
            Medicamentos y pautas de cada adulto mayor.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nuevo medicamento"
          className="min-h-12 flex-row items-center gap-1.5 rounded-xl bg-slate-200 px-4 py-3 active:bg-slate-300"
          onPress={() => open({ kind: 'medication' })}
        >
          <Plus color="#0f172a" size={18} strokeWidth={2.5} />
          <Text className="font-bold text-slate-900">Med</Text>
        </Pressable>
      </View>

      <View className="mt-4">{children}</View>

      <Pressable
        accessibilityRole="button"
        className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 active:bg-teal-800"
        onPress={() => open({ kind: 'prescription', medicationId: null, prescription: null })}
      >
        <Plus color="#ffffff" size={18} strokeWidth={2.5} />
        <Text className="font-bold text-white">Nueva pauta</Text>
      </Pressable>

      <Text className="mb-3 mt-6 text-xl font-extrabold text-slate-900">Pautas médicas</Text>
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
