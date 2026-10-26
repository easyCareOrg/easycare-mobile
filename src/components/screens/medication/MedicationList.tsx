import { Pressable, Text, View } from 'react-native';
import { Clock, Pencil, Trash2 } from 'lucide-react-native';
import withObservables from '@nozbe/with-observables';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import { FORMAT_LABELS, type MedicationFormat } from '@/constants/medication';
import type { Medication, Prescription } from '@/database/models';

type Props = {
  elderlyId: string;
  prescriptions: Prescription[];
  medications: Medication[];
  onEdit: (prescription: Prescription) => void;
  onDelete: (prescription: Prescription) => void;
};

// Las horas llegan del backend como "HH:mm:ss"; en pantalla basta con "HH:mm".
function formatTime(time: string): string {
  return time.slice(0, 5);
}

function formatDose(amount: number): string {
  return String(amount).replace('.', ',');
}

function MedicationList({ prescriptions, medications, onEdit, onDelete }: Props) {
  if (prescriptions.length === 0) {
    return (
      <View className="rounded-2xl border border-slate-200 bg-white p-5">
        <Text className="text-base text-slate-500">
          Este adulto mayor todavía no tiene pautas médicas.
        </Text>
      </View>
    );
  }

  const medicationById = new Map(medications.map((medication) => [medication.id, medication]));

  return (
    <View className="gap-3">
      {prescriptions.map((prescription) => {
        const medication = medicationById.get(prescription.medicationId);
        return (
          <View
            key={prescription.id}
            accessibilityLabel={`${medication?.name ?? 'Medicamento no disponible'}, ${prescription.doseAmount} ${prescription.doseUnit}, cada ${prescription.frequencyHours} horas, a las ${formatTime(prescription.intakeTime)}`}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <Text className="text-base font-bold text-slate-900">
              {medication?.name ?? 'Medicamento no disponible'}
            </Text>
            {medication ? (
              <Text className="mt-1 text-sm text-slate-600">
                {FORMAT_LABELS[medication.format as MedicationFormat] ?? medication.format}
                {medication.activeIngredient ? ` · ${medication.activeIngredient}` : ''}
              </Text>
            ) : null}

            <View className="mt-3 flex-row flex-wrap gap-x-4 gap-y-1">
              <Text className="text-base text-slate-800">
                {formatDose(prescription.doseAmount)} {prescription.doseUnit}
              </Text>
              <Text className="text-base text-slate-800">Cada {prescription.frequencyHours} h</Text>
              <View className="flex-row items-center gap-1.5">
                <Clock color="#94a3b8" size={14} />
                <Text className="font-mono text-base text-slate-800">
                  {formatTime(prescription.intakeTime)}
                </Text>
              </View>
            </View>

            {prescription.instructions ? (
              <View className="mt-3 rounded-lg bg-slate-100 px-3 py-2">
                <Text className="text-sm text-slate-700">{prescription.instructions}</Text>
              </View>
            ) : null}

            <View className="mt-3 flex-row gap-2">
              <Pressable
                accessibilityRole="button"
                className="min-h-12 flex-row items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 active:bg-slate-200"
                onPress={() => onEdit(prescription)}
              >
                <Pencil color="#475569" size={15} />
                <Text className="text-sm font-bold text-slate-600">Editar pauta</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="min-h-12 flex-row items-center gap-1.5 rounded-lg border border-red-600 bg-red-100 px-3 py-2 active:bg-red-200"
                onPress={() => onDelete(prescription)}
              >
                <Trash2 color="#dc2626" size={15} />
                <Text className="text-sm font-bold text-red-600">Eliminar</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const enhance = withObservables(
  ['elderlyId'],
  ({ elderlyId }: Pick<Props, 'elderlyId' | 'onEdit' | 'onDelete'>) => ({
    prescriptions: database
      .get<Prescription>('prescriptions')
      .query(Q.where('elderly_id', elderlyId), Q.sortBy('intake_time', Q.asc))
      .observe(),
    medications: database
      .get<Medication>('medications')
      .query(Q.where('elderly_id', elderlyId))
      .observe(),
  }),
);

export default enhance(MedicationList);
