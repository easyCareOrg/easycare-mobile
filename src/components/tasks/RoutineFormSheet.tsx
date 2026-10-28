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
import { ChevronDown, X } from 'lucide-react-native';
import { RecurrenceFields } from '@/components/tasks/RecurrenceFields';
import { DEFAULT_ROUTINE_TIME, RECURRENCE_LABELS, RECURRENCE_OPTIONS } from '@/constants/routines';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import type { Routine } from '@/database/models';
import type { RoutineInput } from '@/database/repositories/routines';
import {
  defaultRule,
  normalizeRule,
  todayIso,
  validateNotPast,
  validateRule,
  type RoutineRecurrence,
} from '@/domain/recurrence';
import { formatTime, isValidTime } from '@/utils/time';

interface RoutineFormSheetProps {
  /** Rutina a editar; sin ella el formulario crea una rutina nueva. */
  routine?: Routine | null;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: RoutineInput) => void;
  onClose: () => void;
}

function initialDraft(routine?: Routine | null): RoutineInput {
  return {
    title: routine?.title ?? '',
    description: routine?.description ?? '',
    scheduledTime: routine?.scheduledTime
      ? formatTime(routine.scheduledTime)
      : DEFAULT_ROUTINE_TIME,
    rule: routine ? routine.rule : defaultRule(todayIso()),
  };
}

/** Se monta al abrir y se desmonta al cerrar, así el estado siempre parte de los datos de la tarjeta. */
export function RoutineFormSheet({
  routine,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: RoutineFormSheetProps) {
  const isEditing = Boolean(routine);
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<RoutineInput>(() => initialDraft(routine));
  // Rule as saved, so past dates that already existed are not rejected.
  const [originalRule] = useState(() => routine?.rule ?? null);
  const [today] = useState(todayIso);
  const [isFrequencyOpen, setFrequencyOpen] = useState(false);
  const [isDescriptionTouched, setDescriptionTouched] = useState(false);

  const ruleError =
    validateRule(draft.rule) ?? validateNotPast(normalizeRule(draft.rule), originalRule, today);
  const isDescriptionMissing = draft.description.trim().length === 0;
  const canSubmit =
    !isSaving &&
    draft.title.trim().length > 0 &&
    !isDescriptionMissing &&
    isValidTime(draft.scheduledTime) &&
    ruleError === null;

  function selectRecurrence(recurrence: RoutineRecurrence) {
    // Fields of the previous type are kept while editing and cleared on save.
    setDraft((current) => ({
      ...current,
      rule: { ...current.rule, recurrence, startDate: current.rule.startDate ?? today },
    }));
    setFrequencyOpen(false);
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
              {isEditing ? 'Editar rutina' : 'Nueva rutina'}
            </Text>
            <View className="shrink-0 flex-row items-center gap-1">
              <SyncStatusBadge variant="compact" />
              <Pressable
                className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100"
                onPress={onClose}
              >
                <X color="#334155" size={18} />
              </Pressable>
            </View>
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

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">Descripción *</Text>
            <TextInput
              className="h-24 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={1000}
              multiline
              onBlur={() => setDescriptionTouched(true)}
              onChangeText={(description) => setDraft((current) => ({ ...current, description }))}
              placeholder="Instrucciones para el cuidador..."
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
              value={draft.description}
            />
            {isDescriptionTouched && isDescriptionMissing ? (
              <Text className="mt-1.5 text-sm text-red-700">La descripción es obligatoria.</Text>
            ) : null}

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Horario</Text>
                <TimePickerField
                  onChange={(scheduledTime) =>
                    setDraft((current) => ({ ...current, scheduledTime }))
                  }
                  value={draft.scheduledTime}
                />
              </View>

              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Frecuencia</Text>
                <Pressable
                  className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3"
                  onPress={() => setFrequencyOpen((open) => !open)}
                >
                  <Text className="text-base text-slate-900">
                    {RECURRENCE_LABELS[draft.rule.recurrence]}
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
                      option === draft.rule.recurrence ? 'bg-teal-50' : 'bg-white'
                    }`}
                    onPress={() => selectRecurrence(option)}
                  >
                    <Text className="text-base text-slate-900">{RECURRENCE_LABELS[option]}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <RecurrenceFields
              key={draft.rule.recurrence}
              onChange={(rule) => setDraft((current) => ({ ...current, rule }))}
              rule={draft.rule}
              today={today}
            />

            {ruleError ? <Text className="mt-3 text-sm text-red-700">{ruleError}</Text> : null}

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
