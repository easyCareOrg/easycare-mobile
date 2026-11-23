import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { AlertTriangle, X } from 'lucide-react-native';
import { SelectField, type SelectOption } from '@/components/screens/medication/SelectField';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { Visit } from '@/database/models';
import {
  HOME_LOCATION,
  LOCATION_MAX_LENGTH,
  MODALITY_LABELS,
  NOTES_MAX_LENGTH,
  PROFESSIONAL_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  findOverlappingVisits,
  formatOverlapWarning,
  normalizeVisitInput,
  validateVisitInput,
  type VisitInput,
  type VisitLike,
  type VisitModality,
} from '@/domain/visits';

type Props = {
  /** null when creating. */
  visit: Visit | null;
  today: string;
  /** Active circle members that can accompany or receive the professional. */
  attendeeOptions: SelectOption[];
  /** Other visits of the same elderly, for the overlap warning. */
  existing: readonly VisitLike[];
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (input: VisitInput) => void;
  onClose: () => void;
};

const inputClass =
  'min-h-12 rounded-[10px] border border-[#dce5ef] bg-white px-3 py-3 text-base text-[#08233f]';

function FieldLabel({ children, required = false }: { children: ReactNode; required?: boolean }) {
  return (
    <Text className="text-sm font-semibold text-[#355370]">
      {children}
      {required ? <Text className="text-[#0f7f7a]"> *</Text> : null}
    </Text>
  );
}

function initialDraft(
  visit: Visit | null,
  today: string,
  activeIds: ReadonlySet<string>,
): VisitInput {
  if (visit) {
    return {
      title: visit.title,
      professional: visit.professional,
      modality: visit.modality,
      visitDate: visit.visitDate,
      startTime: visit.startTime,
      endTime: visit.endTime,
      location: visit.location,
      // An attendee who is no longer active is cleared: the backend rejects keeping it.
      attendeeId: activeIds.has(visit.attendeeId) ? visit.attendeeId : '',
      notes: visit.notes,
    };
  }
  return {
    title: '',
    professional: null,
    modality: 'EXTERNAL',
    visitDate: today,
    startTime: '10:00',
    endTime: '11:00',
    location: null,
    attendeeId: '',
    notes: null,
  };
}

export function VisitFormSheet({
  visit,
  today,
  attendeeOptions,
  existing,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: Props) {
  const isEditing = visit !== null;
  const staleAttendee =
    visit !== null && !attendeeOptions.some((option) => option.value === visit.attendeeId);
  const [draft, setDraft] = useState<VisitInput>(() =>
    initialDraft(visit, today, new Set(attendeeOptions.map((option) => option.value))),
  );
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  /** True once the selected attendee was dropped because they stopped being active. */
  const [attendeeDropped, setAttendeeDropped] = useState(false);

  // Memberships can change while the sheet is open (a sync revokes someone): never keep an
  // attendee the selector no longer offers, so the submit cannot send an inactive member.
  if (draft.attendeeId && !attendeeOptions.some((option) => option.value === draft.attendeeId)) {
    setDraft((current) => ({ ...current, attendeeId: '' }));
    setAttendeeDropped(true);
  }
  /** Date + times the user already confirmed despite the overlap. */
  const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
  const [showOverlap, setShowOverlap] = useState(false);

  const validationError = validateVisitInput(draft, {
    today,
    originalDate: visit?.visitDate ?? null,
  });
  const overlaps = useMemo(
    () => findOverlappingVisits(draft, existing, visit?.id ?? null),
    [draft, existing, visit],
  );
  const overlapKey = `${draft.visitDate}|${draft.startTime}|${draft.endTime}`;
  const overlapMessage = formatOverlapWarning(overlaps);

  function update(patch: Partial<VisitInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    if ('visitDate' in patch || 'startTime' in patch || 'endTime' in patch) {
      setShowOverlap(false);
    }
  }

  function setModality(modality: VisitModality) {
    setDraft((current) => ({
      ...current,
      modality,
      // Home: fixed address. Back to external: the user must type the address.
      location:
        modality === 'HOME'
          ? HOME_LOCATION
          : current.location === HOME_LOCATION
            ? null
            : current.location,
    }));
  }

  function requestSave() {
    setAttemptedSubmit(true);
    if (validationError) {
      return;
    }
    if (overlaps.length > 0 && confirmedKey !== overlapKey) {
      setShowOverlap(true);
      return;
    }
    onSubmit(normalizeVisitInput(draft));
  }

  function saveAnyway() {
    setConfirmedKey(overlapKey);
    setShowOverlap(false);
    onSubmit(normalizeVisitInput(draft));
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.5)"
      keyboardAvoiding
      sheetStyle={{ paddingTop: 12, backgroundColor: '#ffffff', maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-slate-300" />

      <View className="mb-3 flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-lg font-bold text-[#08233f]" accessibilityRole="header">
          {isEditing ? 'Editar visita' : 'Nueva visita'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          disabled={isSaving}
          className="h-10 w-10 items-center justify-center rounded-lg bg-slate-100"
          onPress={onClose}
        >
          <X color="#475569" size={18} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-4"
      >
        <View className="gap-2">
          <FieldLabel required>Título o motivo</FieldLabel>
          <TextInput
            className={inputClass}
            editable={!isSaving}
            maxLength={TITLE_MAX_LENGTH}
            onChangeText={(title) => update({ title })}
            placeholder="Ej: Revisión Cardiología"
            placeholderTextColor="#94a3b8"
            value={draft.title}
          />
        </View>

        <View className="gap-2">
          <FieldLabel>Profesional o especialidad</FieldLabel>
          <TextInput
            className={inputClass}
            editable={!isSaving}
            maxLength={PROFESSIONAL_MAX_LENGTH}
            onChangeText={(professional) => update({ professional })}
            placeholder="Ej: Dra. Laura Vega · Cardiología"
            placeholderTextColor="#94a3b8"
            value={draft.professional ?? ''}
          />
        </View>

        <View className="gap-2">
          <FieldLabel required>Modalidad</FieldLabel>
          <View className="flex-row gap-2">
            {(['EXTERNAL', 'HOME'] as const).map((value) => {
              const selected = draft.modality === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={isSaving}
                  onPress={() => setModality(value)}
                  className={`min-h-12 flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                    selected ? 'border-[#0f7f7a] bg-[#dcfce7]' : 'border-[#dce5ef] bg-white'
                  }`}
                >
                  <Text
                    className={`text-center text-sm font-semibold ${
                      selected ? 'text-[#0f7f7a]' : 'text-[#08233f]'
                    }`}
                  >
                    {MODALITY_LABELS[value]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-2">
          <FieldLabel required>Fecha</FieldLabel>
          <DatePickerField
            value={draft.visitDate}
            minimumDate={today}
            onChange={(visitDate) => update({ visitDate })}
          />
        </View>

        <View className="flex-row gap-3">
          <View className="flex-1 gap-2">
            <FieldLabel required>Inicio</FieldLabel>
            <TimePickerField
              value={draft.startTime}
              onChange={(startTime) => update({ startTime })}
            />
          </View>
          <View className="flex-1 gap-2">
            <FieldLabel required>Fin</FieldLabel>
            <TimePickerField value={draft.endTime} onChange={(endTime) => update({ endTime })} />
          </View>
        </View>

        <View className="gap-2">
          <FieldLabel required={draft.modality === 'EXTERNAL'}>Lugar o dirección</FieldLabel>
          <TextInput
            className={`${inputClass} ${draft.modality === 'HOME' ? 'bg-slate-100 text-slate-500' : ''}`}
            editable={!isSaving && draft.modality === 'EXTERNAL'}
            maxLength={LOCATION_MAX_LENGTH}
            onChangeText={(location) => update({ location })}
            placeholder="Ej: Hospital Clínico, Planta 2"
            placeholderTextColor="#94a3b8"
            value={draft.modality === 'HOME' ? HOME_LOCATION : (draft.location ?? '')}
          />
          {draft.modality === 'HOME' ? (
            <Text className="text-xs text-slate-500">
              Las visitas en el domicilio usan siempre «{HOME_LOCATION}».
            </Text>
          ) : null}
        </View>

        <View className="gap-2">
          <FieldLabel required>Persona encargada</FieldLabel>
          <SelectField
            label="Persona encargada"
            options={attendeeOptions}
            value={draft.attendeeId || null}
            placeholder="Selecciona quién acompaña o recibe"
            emptyMessage="No hay miembros activos en el círculo."
            onChange={(attendeeId) => update({ attendeeId })}
          />
          {(staleAttendee || attendeeDropped) && !draft.attendeeId ? (
            <Text accessibilityLiveRegion="polite" className="text-sm text-amber-800">
              La persona encargada ya no está activa en el círculo. Elige otra.
            </Text>
          ) : null}
        </View>

        <View className="gap-2">
          <FieldLabel>Notas preparatorias</FieldLabel>
          <TextInput
            className="rounded-[10px] border border-[#dce5ef] bg-white px-3 py-3 text-base text-[#08233f]"
            style={{ minHeight: 90, textAlignVertical: 'top' }}
            multiline
            editable={!isSaving}
            maxLength={NOTES_MAX_LENGTH}
            onChangeText={(notes) => update({ notes })}
            placeholder="Ej: Acudir en ayunas de 8 horas"
            placeholderTextColor="#94a3b8"
            value={draft.notes ?? ''}
          />
        </View>

        {attemptedSubmit && validationError ? (
          <Text
            accessibilityLiveRegion="polite"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {validationError}
          </Text>
        ) : null}

        {showOverlap && overlapMessage ? (
          <View
            accessibilityLiveRegion="assertive"
            className="gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-3"
          >
            <View className="flex-row items-start gap-2">
              <AlertTriangle color="#b45309" size={18} />
              <Text className="flex-1 text-sm font-semibold text-amber-900">{overlapMessage}</Text>
            </View>
            <Text className="text-sm text-amber-900">
              ¿Quieres guardarla de todos modos o corregir la hora?
            </Text>
            <View className="flex-row gap-2">
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                className="min-h-11 flex-1 items-center justify-center rounded-xl border border-amber-300 bg-white px-3"
                onPress={() => setShowOverlap(false)}
              >
                <Text className="text-sm font-semibold text-amber-900">Corregir hora</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                className="min-h-11 flex-1 items-center justify-center rounded-xl bg-amber-600 px-3"
                onPress={saveAnyway}
              >
                <Text className="text-sm font-semibold text-white">Guardar de todos modos</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {errorMessage ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMessage}
          </Text>
        ) : null}
      </ScrollView>

      <View className="mt-2 flex-row gap-3 border-t border-slate-200 pt-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar"
          disabled={isSaving}
          className="min-h-12 flex-1 items-center justify-center rounded-xl bg-slate-100 px-3"
          onPress={onClose}
        >
          <Text className="text-base font-semibold text-slate-700">Cancelar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Guardar visita"
          disabled={isSaving}
          className="min-h-12 flex-[1.4] items-center justify-center rounded-xl bg-[#0f7f7a] px-3"
          onPress={requestSave}
        >
          <Text className="text-base font-semibold text-white">
            {isSaving ? 'Guardando…' : 'Guardar visita'}
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
