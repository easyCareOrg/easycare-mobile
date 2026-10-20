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
import { ChevronDown, Clock, X } from 'lucide-react-native';
import type { DailyTask, RoutineDraft, RoutineRecurrence } from '@/api';
import { DEFAULT_ROUTINE_TIME, RECURRENCE_LABELS, RECURRENCE_OPTIONS } from '@/constants/routines';
import { formatTime, isValidTime } from '@/utils/time';

interface RoutineFormSheetProps {
  /** Tarea a editar; sin ella el formulario crea una rutina nueva. */
  task?: DailyTask | null;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: RoutineDraft) => void;
  onClose: () => void;
}

function initialDraft(task?: DailyTask | null): RoutineDraft {
  return {
    title: task?.routineTitle ?? '',
    description: task?.routineDescription ?? '',
    scheduledTime: task?.scheduledTime ? formatTime(task.scheduledTime) : DEFAULT_ROUTINE_TIME,
    recurrence: task?.recurrence ?? 'DAILY',
  };
}

/** Se monta al abrir y se desmonta al cerrar, así el estado siempre parte de los datos de la tarjeta. */
export function RoutineFormSheet({
  task,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: RoutineFormSheetProps) {
  const isEditing = Boolean(task);
  const [draft, setDraft] = useState<RoutineDraft>(() => initialDraft(task));
  const [isFrequencyOpen, setFrequencyOpen] = useState(false);

  const canSubmit = !isSaving && draft.title.trim().length > 0 && isValidTime(draft.scheduledTime);

  function selectRecurrence(recurrence: RoutineRecurrence) {
    setDraft((current) => ({ ...current, recurrence }));
    setFrequencyOpen(false);
  }

  return (
    <Modal animationType="slide" transparent visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/50"
      >
        <Pressable className="flex-1" onPress={onClose} />

        <View className="max-h-[92%] rounded-t-3xl bg-white px-5 pb-8 pt-3">
          <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-slate-200" />

          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-slate-900">
              {isEditing ? 'Editar rutina' : 'Nueva rutina'}
            </Text>
            <Pressable
              className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
              onPress={onClose}
            >
              <X color="#334155" size={18} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-600">
              Nombre de la actividad *
            </Text>
            <TextInput
              className="rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={120}
              onChangeText={(title) => setDraft((current) => ({ ...current, title }))}
              placeholder="Ej: Aseo matutino"
              placeholderTextColor="#94a3b8"
              value={draft.title}
            />

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">Descripción</Text>
            <TextInput
              className="h-24 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={1000}
              multiline
              onChangeText={(description) => setDraft((current) => ({ ...current, description }))}
              placeholder="Instrucciones para el cuidador..."
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
              value={draft.description}
            />

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Horario</Text>
                <View className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3">
                  <TextInput
                    className="flex-1 py-3 text-base text-slate-900"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    onChangeText={(scheduledTime) =>
                      setDraft((current) => ({ ...current, scheduledTime }))
                    }
                    placeholder="HH:mm"
                    placeholderTextColor="#94a3b8"
                    value={draft.scheduledTime}
                  />
                  <Clock color="#0f172a" size={16} />
                </View>
              </View>

              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Frecuencia</Text>
                <Pressable
                  className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3"
                  onPress={() => setFrequencyOpen((open) => !open)}
                >
                  <Text className="text-base text-slate-900">
                    {RECURRENCE_LABELS[draft.recurrence]}
                  </Text>
                  <ChevronDown color="#0f172a" size={16} />
                </Pressable>
              </View>
            </View>

            {isFrequencyOpen ? (
              <View className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                {RECURRENCE_OPTIONS.map((option) => (
                  <Pressable
                    key={option}
                    className={`px-3 py-3 active:bg-slate-100 ${
                      option === draft.recurrence ? 'bg-teal-50' : 'bg-white'
                    }`}
                    onPress={() => selectRecurrence(option)}
                  >
                    <Text className="text-base text-slate-900">{RECURRENCE_LABELS[option]}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {errorMessage ? (
              <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </Text>
            ) : null}

            <View className="mt-5 flex-row gap-3">
              <Pressable
                className="flex-1 items-center rounded-xl bg-slate-100 py-3.5 active:bg-slate-200"
                onPress={onClose}
              >
                <Text className="text-base font-bold text-slate-900">Cancelar</Text>
              </Pressable>
              <Pressable
                className={`flex-1 items-center rounded-xl py-3.5 ${
                  canSubmit ? 'bg-teal-700 active:bg-teal-800' : 'bg-slate-200'
                }`}
                disabled={!canSubmit}
                onPress={() => onSubmit({ ...draft, title: draft.title.trim() })}
              >
                <Text
                  className={`text-base font-bold ${canSubmit ? 'text-white' : 'text-slate-500'}`}
                >
                  {isSaving ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Añadir rutina'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
