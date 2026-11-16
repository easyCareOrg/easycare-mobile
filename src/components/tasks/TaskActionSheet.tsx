import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';

export type TaskSheetOutcome = 'COMPLETED' | 'SKIPPED';

interface TaskActionSheetProps {
  outcome: TaskSheetOutcome;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (note: string) => void;
  onClose: () => void;
}

const COPY = {
  COMPLETED: {
    title: '¿Cómo ha ido la tarea?',
    hint: 'Añade observaciones para el registro del historial.',
    label: 'Observaciones (opcional)',
    placeholder: 'Ej: Comió bien, terminó el zumo.',
    submit: 'Registrar como completada',
    submitClass: 'bg-teal-700 active:bg-teal-800',
    required: false,
  },
  SKIPPED: {
    title: '¿Por qué se omite esta tarea?',
    hint: 'Indica el motivo para el registro del historial.',
    label: 'Motivo *',
    placeholder: 'Ej: Se encontraba indispuesto.',
    submit: 'Registrar como omitida',
    submitClass: 'bg-red-600 active:bg-red-700',
    required: true,
  },
} as const;

/** Modal inferior para completar u omitir una tarea. Se monta al abrir y se desmonta al cerrar. */
export function TaskActionSheet({
  outcome,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: TaskActionSheetProps) {
  const [note, setNote] = useState('');
  const copy = COPY[outcome];
  const canSubmit = !isSaving && (!copy.required || note.trim().length > 0);

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.5)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-slate-200" />

      <View className="flex-row items-center justify-between">
        <Text className="mr-2 flex-1 text-lg font-bold text-slate-900">{copy.title}</Text>
        <Pressable
          className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
          onPress={onClose}
        >
          <X color="#334155" size={18} />
        </Pressable>
      </View>

      <Text className="mt-4 text-base text-slate-500">{copy.hint}</Text>

      <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">{copy.label}</Text>
      <TextInput
        autoFocus
        className="h-24 rounded-xl border border-teal-700 px-3 py-3 text-base text-slate-900"
        maxLength={500}
        multiline
        onChangeText={setNote}
        placeholder={copy.placeholder}
        placeholderTextColor="#94a3b8"
        textAlignVertical="top"
        value={note}
      />

      {errorMessage ? (
        <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMessage}
        </Text>
      ) : null}

      <View className="mt-5 flex-row gap-3">
        <Pressable
          className="flex-1 items-center justify-center rounded-xl bg-slate-100 py-3.5 active:bg-slate-200"
          onPress={onClose}
        >
          <Text className="text-base font-bold text-slate-900">Cancelar</Text>
        </Pressable>
        <Pressable
          className={`flex-1 items-center justify-center rounded-xl py-3.5 ${
            canSubmit ? copy.submitClass : 'bg-slate-200'
          }`}
          disabled={!canSubmit}
          onPress={() => onSubmit(note)}
        >
          <Text
            className={`text-center text-base font-bold ${
              canSubmit ? 'text-white' : 'text-slate-500'
            }`}
          >
            {isSaving ? 'Guardando…' : copy.submit}
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
