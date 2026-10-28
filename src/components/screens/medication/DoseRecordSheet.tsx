import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Minus, X } from 'lucide-react-native';
import { formatDoseText } from '@/domain/medication';
import { validateReason, type DoseOutcome } from '@/domain/emar';
import type { Dose } from '@/hooks/useTodayDoses';
import { dateToTime } from '@/utils/time';

type Props = {
  dose: Dose;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (outcome: DoseOutcome, reason: string) => void;
  onClose: () => void;
};

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta el motivo escrito. */
export function DoseRecordSheet({ dose, isSaving, errorMessage, onSubmit, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const name = dose.medication?.name ?? 'Medicamento no disponible';

  function submit(outcome: DoseOutcome) {
    if (isSaving) {
      return;
    }
    const error = validateReason(outcome, reason);
    setReasonError(error);
    if (!error) {
      onSubmit(outcome, reason);
    }
  }

  return (
    <Modal animationType="slide" transparent visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/50"
        style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}
      >
        <Pressable className="flex-1" onPress={onClose} />

        <View
          className="max-h-[92%] rounded-t-3xl bg-white px-5 pb-8 pt-3"
          style={{ paddingBottom: Math.max(32, insets.bottom) }}
        >
          <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-slate-200" />

          <View className="flex-row items-center justify-between">
            <Text className="mr-2 flex-1 text-lg font-bold text-slate-900" numberOfLines={2}>
              {name}
            </Text>
            <View className="shrink-0 flex-row items-center gap-1">
              <SyncStatusBadge variant="compact" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                className="h-12 w-12 items-center justify-center rounded-xl bg-slate-100 active:bg-slate-200"
                onPress={onClose}
              >
                <X color="#334155" size={20} />
              </Pressable>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            <Text className="mt-2 text-base text-slate-600">
              {formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit)} ·
              Programado a las {dateToTime(new Date(dose.scheduledTime))}
            </Text>

            <View className="mt-5 gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tomado"
                className={`min-h-14 flex-row items-center justify-center gap-2 rounded-xl py-3 ${
                  isSaving ? 'bg-slate-200' : 'bg-green-700 active:bg-green-800'
                }`}
                disabled={isSaving}
                onPress={() => submit('ADMINISTERED')}
              >
                <Check color={isSaving ? '#64748b' : '#ffffff'} size={20} strokeWidth={3} />
                <Text
                  className={`text-base font-bold ${isSaving ? 'text-slate-500' : 'text-white'}`}
                >
                  {isSaving ? 'Guardando…' : 'Tomado'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Omitido"
                className="min-h-14 flex-row items-center justify-center gap-2 rounded-xl border border-orange-600 bg-white py-3 active:bg-orange-50"
                disabled={isSaving}
                onPress={() => submit('OMITTED')}
              >
                <Minus color="#c2410c" size={20} strokeWidth={3} />
                <Text className="text-base font-bold text-orange-700">Omitido</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rechazado"
                className="min-h-14 flex-row items-center justify-center gap-2 rounded-xl border border-red-600 bg-white py-3 active:bg-red-50"
                disabled={isSaving}
                onPress={() => submit('REFUSED')}
              >
                <X color="#b91c1c" size={20} strokeWidth={3} />
                <Text className="text-base font-bold text-red-700">Rechazado</Text>
              </Pressable>
            </View>

            <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-600">
              Motivo de excepción (Omitido / Rechazado)
            </Text>
            <TextInput
              accessibilityLabel="Motivo de excepción"
              className={`min-h-20 rounded-xl border px-3 py-3 text-base text-slate-900 ${
                reasonError ? 'border-red-600' : 'border-slate-200'
              }`}
              maxLength={500}
              multiline
              onChangeText={(text) => {
                setReason(text);
                setReasonError(null);
              }}
              placeholder="Ej: Estaba dormido, náuseas previas…"
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
              value={reason}
            />
            {reasonError ? (
              <Text className="mt-1.5 text-sm text-red-700">{reasonError}</Text>
            ) : null}

            {errorMessage ? (
              <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              className="mt-5 min-h-12 items-center justify-center rounded-xl bg-slate-100 py-3 active:bg-slate-200"
              onPress={onClose}
            >
              <Text className="text-base font-bold text-slate-900">Cancelar</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
