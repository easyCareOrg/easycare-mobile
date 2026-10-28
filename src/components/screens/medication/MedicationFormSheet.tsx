import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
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
import { X } from 'lucide-react-native';
import { FORMAT_LABELS, FORMAT_OPTIONS, type MedicationFormat } from '@/constants/medication';
import { hasErrors, validateMedication, type MedicationDraft } from '@/domain/medication';
import { SelectField } from './SelectField';

export type MedicationSubmitAction = 'save' | 'saveAndPrescribe';

interface MedicationFormSheetProps {
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: MedicationDraft, action: MedicationSubmitAction) => void;
  onClose: () => void;
}

const EMPTY_DRAFT: MedicationDraft = { name: '', activeIngredient: '', format: 'PILL' };

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta lo escrito. */
export function MedicationFormSheet({
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: MedicationFormSheetProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<MedicationDraft>(EMPTY_DRAFT);
  const [showErrors, setShowErrors] = useState(false);
  const errors = validateMedication(draft);

  function submit(action: MedicationSubmitAction) {
    if (isSaving) {
      return;
    }
    if (hasErrors(errors)) {
      setShowErrors(true);
      return;
    }
    onSubmit(draft, action);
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
              Nuevo medicamento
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
            <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-600">Nombre comercial *</Text>
            <TextInput
              accessibilityLabel="Nombre comercial"
              className="min-h-12 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={150}
              onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
              placeholder="Ej: Paracetamol Cinfa"
              placeholderTextColor="#94a3b8"
              value={draft.name}
            />
            {showErrors && errors.name ? (
              <Text className="mt-1.5 text-sm text-red-700">{errors.name}</Text>
            ) : null}

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">
              Principio activo (opcional)
            </Text>
            <TextInput
              accessibilityLabel="Principio activo"
              className="min-h-12 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={150}
              onChangeText={(activeIngredient) =>
                setDraft((current) => ({ ...current, activeIngredient }))
              }
              placeholder="Ej: Paracetamol"
              placeholderTextColor="#94a3b8"
              value={draft.activeIngredient}
            />
            {showErrors && errors.activeIngredient ? (
              <Text className="mt-1.5 text-sm text-red-700">{errors.activeIngredient}</Text>
            ) : null}

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">Formato *</Text>
            <SelectField
              label="Formato"
              onChange={(format) =>
                setDraft((current) => ({ ...current, format: format as MedicationFormat }))
              }
              options={FORMAT_OPTIONS.map((format) => ({
                value: format,
                label: FORMAT_LABELS[format],
              }))}
              value={draft.format}
            />

            {errorMessage ? (
              <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </Text>
            ) : null}

            <View className="mt-5 gap-3">
              <Pressable
                accessibilityRole="button"
                className={`min-h-12 items-center justify-center rounded-xl py-3 ${
                  isSaving ? 'bg-slate-200' : 'bg-teal-700 active:bg-teal-800'
                }`}
                disabled={isSaving}
                onPress={() => submit('saveAndPrescribe')}
              >
                <Text
                  className={`text-base font-bold ${isSaving ? 'text-slate-500' : 'text-white'}`}
                >
                  {isSaving ? 'Guardando…' : 'Añadir y crear pauta →'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="min-h-12 items-center justify-center rounded-xl border border-slate-200 py-3 active:bg-slate-50"
                disabled={isSaving}
                onPress={() => submit('save')}
              >
                <Text className="text-base font-bold text-slate-900">Solo añadir</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="min-h-12 items-center justify-center rounded-xl bg-slate-100 py-3 active:bg-slate-200"
                onPress={onClose}
              >
                <Text className="text-base font-bold text-slate-900">Cancelar</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
