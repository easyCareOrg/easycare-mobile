import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  AlertCircle,
  Calendar,
  Check,
  Droplet,
  HeartHandshake,
  Plus,
  ShieldAlert,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { createCircle, isApiError, updateElderly } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import type { Elderly } from '@/database/models';
import { syncDatabase } from '@/database/sync';

type PickerModule = typeof import('@react-native-community/datetimepicker');

function loadPicker(): PickerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-community/datetimepicker') as PickerModule;
  } catch {
    return null;
  }
}

const picker = loadPicker();

const BLOOD_ROW_1 = ['A+', 'A-', 'B+', 'B-'] as const;
const BLOOD_ROW_2 = ['AB+', 'AB-', 'O+', 'O-'] as const;

const QUICK_ALLERGIES = [
  'Penicilina',
  'Lactosa',
  'Frutos secos',
  'Gluten',
  'Ibuprofeno / AINEs',
  'Polen',
] as const;

function parseBirthDate(isoStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [year, month, day] = isoStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }
  return new Date(1950, 0, 1);
}

function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidPastOrPresentIsoDate(isoStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    return false;
  }
  const [year, month, day] = isoStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return false;
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return date <= today;
}

type Props = {
  visible: boolean;
  mode: 'create' | 'edit';
  elderly?: Elderly | null;
  onSaved?: (elderlyId: string) => void;
  onClose: () => void;
};

function ElderlyFormModalContent({
  mode,
  elderly = null,
  onSaved,
  onClose,
}: Omit<Props, 'visible'>) {
  const { updateAuthenticatedUser } = useAuth();
  const activeElderlyContext = useOptionalActiveElderly();

  const [firstName, setFirstName] = useState(mode === 'edit' ? (elderly?.firstName ?? '') : '');
  const [lastName, setLastName] = useState(mode === 'edit' ? (elderly?.lastName ?? '') : '');
  const [birthDate, setBirthDate] = useState(mode === 'edit' ? (elderly?.birthDate ?? '') : '');
  const [bloodType, setBloodType] = useState<string | null>(
    mode === 'edit' ? (elderly?.bloodType ?? null) : null,
  );
  const [allergies, setAllergies] = useState(mode === 'edit' ? (elderly?.allergies ?? '') : '');
  const [alsoCaregiver, setAlsoCaregiver] = useState(true);

  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastNameRef = useRef<TextInput>(null);
  const birthDateRef = useRef<TextInput>(null);

  function handleBirthDateChange(text: string) {
    setError(null);
    const digitsOnly = text.replace(/\D/g, '');
    if (digitsOnly.length === 8 && !text.includes('-')) {
      setBirthDate(`${digitsOnly.slice(0, 4)}-${digitsOnly.slice(4, 6)}-${digitsOnly.slice(6, 8)}`);
      return;
    }
    setBirthDate(text);
  }

  function openDatePicker() {
    if (Platform.OS === 'android' && picker?.DateTimePickerAndroid) {
      picker.DateTimePickerAndroid.open({
        value: parseBirthDate(birthDate),
        mode: 'date',
        maximumDate: new Date(),
        onChange: (event: DateTimePickerEvent, selectedDate?: Date) => {
          if (event.type === 'set' && selectedDate) {
            setBirthDate(toIsoDateString(selectedDate));
            setError(null);
          }
        },
      });
    } else if (Platform.OS === 'ios' && picker?.default) {
      setIosPickerOpen((prev) => !prev);
    } else {
      birthDateRef.current?.focus();
    }
  }

  function isAllergySelected(tag: string): boolean {
    if (!allergies) return false;
    return allergies
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .includes(tag.toLowerCase());
  }

  function toggleQuickAllergy(tag: string) {
    const items = allergies
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = items.findIndex((item) => item.toLowerCase() === tag.toLowerCase());
    const next = idx >= 0 ? items.filter((_, i) => i !== idx) : [...items, tag];
    setAllergies(next.join(', '));
  }

  async function handleSubmit() {
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedBirth = birthDate.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError('El nombre y los apellidos son obligatorios.');
      return;
    }
    if (trimmedBirth && !isValidPastOrPresentIsoDate(trimmedBirth)) {
      setError('Introduce una fecha de nacimiento válida en formato AAAA-MM-DD.');
      return;
    }

    const normalizedBlood = bloodType === 'No lo sé' ? null : bloodType;
    const normalizedAllergies = allergies.trim() || null;

    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        const response = await createCircle({
          firstName: trimmedFirst,
          lastName: trimmedLast,
          birthDate: trimmedBirth || null,
          bloodType: normalizedBlood,
          allergies: normalizedAllergies,
          alsoCaregiver,
        });
        await updateAuthenticatedUser(authUserFromAuthResponse(response.auth), {
          accessToken: response.auth.accessToken,
          refreshToken: response.auth.refreshToken ?? null,
        });
        await syncDatabase();
        activeElderlyContext?.setActiveElderlyId(response.elderlyId);
        onSaved?.(response.elderlyId);
        onClose();
      } else {
        if (!elderly) {
          setError('No se encontró la ficha a editar.');
          setSubmitting(false);
          return;
        }
        await updateElderly(elderly.id, {
          firstName: trimmedFirst,
          lastName: trimmedLast,
          birthDate: trimmedBirth || null,
          bloodType: normalizedBlood,
          allergies: normalizedAllergies,
        });
        await syncDatabase();
        onSaved?.(elderly.id);
        onClose();
      }
    } catch (err) {
      setSubmitting(false);
      setError(
        isApiError(err)
          ? err.message
          : mode === 'create'
            ? 'No se pudo dar de alta a la persona mayor.'
            : 'No se pudo guardar la ficha médica.',
      );
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-end bg-black/50"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar formulario de persona mayor"
        disabled={submitting}
        className="flex-1"
        onPress={onClose}
      />

      <View className="max-h-[90%] rounded-t-3xl bg-white px-5 pb-8 pt-5">
        <View className="mb-1 self-center h-1.5 w-12 rounded-full bg-slate-200" />

        <View className="mt-2 flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-teal-50">
              <HeartHandshake size={22} color="#0f766e" />
            </View>
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
                {mode === 'create' ? 'Añadir persona mayor' : 'Editar ficha médica'}
              </Text>
              <Text className="mt-0.5 text-xs text-slate-500">
                {mode === 'create'
                  ? 'Crea un nuevo círculo de cuidado y configura su ficha básica'
                  : 'Actualiza los datos personales y de salud visibles para el equipo'}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            disabled={submitting}
            onPress={onClose}
            className="h-10 w-10 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
          >
            <X size={20} color="#475569" />
          </Pressable>
        </View>

        <ScrollView
          className="mt-4"
          contentContainerClassName="gap-4 pb-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Nombre y Apellidos */}
          <View className="gap-3 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
            <View>
              <Text className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                Nombre <Text className="text-teal-700">*</Text>
              </Text>
              <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <User size={17} color="#64748b" style={{ marginRight: 8 }} />
                <TextInput
                  className="flex-1 text-base text-slate-900"
                  placeholder="María"
                  placeholderTextColor="#94a3b8"
                  value={firstName}
                  editable={!submitting}
                  onChangeText={(val) => {
                    setFirstName(val);
                    if (error) setError(null);
                  }}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => lastNameRef.current?.focus()}
                />
              </View>
            </View>

            <View>
              <Text className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                Apellidos <Text className="text-teal-700">*</Text>
              </Text>
              <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <User size={17} color="#64748b" style={{ marginRight: 8 }} />
                <TextInput
                  ref={lastNameRef}
                  className="flex-1 text-base text-slate-900"
                  placeholder="López García"
                  placeholderTextColor="#94a3b8"
                  value={lastName}
                  editable={!submitting}
                  onChangeText={(val) => {
                    setLastName(val);
                    if (error) setError(null);
                  }}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => birthDateRef.current?.focus()}
                />
              </View>
            </View>

            <View>
              <View className="mb-1.5 flex-row items-center justify-between">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Fecha de nacimiento
                </Text>
                <Text className="text-[11px] text-slate-400">Opcional</Text>
              </View>
              <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <Calendar size={17} color="#64748b" style={{ marginRight: 8 }} />
                <TextInput
                  ref={birthDateRef}
                  className="flex-1 text-base text-slate-900"
                  placeholder="AAAA-MM-DD"
                  placeholderTextColor="#94a3b8"
                  value={birthDate}
                  editable={!submitting}
                  onChangeText={handleBirthDateChange}
                  autoCapitalize="none"
                  keyboardType="numbers-and-punctuation"
                />
                {birthDate.length > 0 && !submitting ? (
                  <Pressable
                    onPress={() => setBirthDate('')}
                    hitSlop={8}
                    className="mr-1.5 rounded-full bg-slate-200/80 p-1"
                  >
                    <X size={12} color="#475569" />
                  </Pressable>
                ) : null}
                {picker ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Abrir calendario"
                    disabled={submitting}
                    onPress={openDatePicker}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 active:bg-teal-100"
                  >
                    <Text className="text-xs font-semibold text-teal-800">Calendario</Text>
                  </Pressable>
                ) : null}
              </View>

              {Platform.OS === 'ios' && isIosPickerOpen && picker?.default ? (
                <View className="mt-2.5 rounded-xl border border-teal-100 bg-teal-50/50 p-3">
                  <View className="flex-row items-center justify-between border-b border-teal-100/60 pb-2">
                    <Text className="text-xs font-semibold text-teal-800">Seleccionar fecha</Text>
                    <Pressable
                      onPress={() => setIosPickerOpen(false)}
                      className="rounded-lg bg-teal-700 px-3 py-1"
                    >
                      <Text className="text-xs font-semibold text-white">Listo</Text>
                    </Pressable>
                  </View>
                  <picker.default
                    display="spinner"
                    locale="es-ES"
                    maximumDate={new Date()}
                    mode="date"
                    value={parseBirthDate(birthDate)}
                    onChange={(_event: DateTimePickerEvent, selectedDate?: Date) => {
                      if (selectedDate) {
                        setBirthDate(toIsoDateString(selectedDate));
                        setError(null);
                      }
                    }}
                  />
                </View>
              ) : null}
            </View>
          </View>

          {/* Grupo sanguíneo y Alergias */}
          <View className="gap-4 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
            <View>
              <View className="mb-2 flex-row items-center justify-between">
                <View className="flex-row items-center gap-1.5">
                  <Droplet size={14} color="#0f766e" />
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Grupo sanguíneo
                  </Text>
                </View>
                <Text className="text-[11px] text-slate-400">Opcional</Text>
              </View>

              <View className="gap-2">
                {[BLOOD_ROW_1, BLOOD_ROW_2].map((row, rowIdx) => (
                  <View key={rowIdx} className="flex-row gap-2">
                    {row.map((option) => {
                      const selected = bloodType === option;
                      return (
                        <Pressable
                          key={option}
                          accessibilityRole="button"
                          accessibilityLabel={`Grupo sanguíneo ${option}`}
                          accessibilityState={{ selected }}
                          disabled={submitting}
                          onPress={() => setBloodType(selected ? null : option)}
                          className={`h-11 flex-1 items-center justify-center rounded-xl border ${
                            selected ? 'border-teal-700 bg-teal-700' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <Text
                            className={`text-sm font-bold ${
                              selected ? 'text-white' : 'text-slate-700'
                            }`}
                          >
                            {option}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: bloodType === 'No lo sé' }}
                disabled={submitting}
                onPress={() => setBloodType(bloodType === 'No lo sé' ? null : 'No lo sé')}
                className={`mt-2 flex-row items-center justify-center rounded-xl border py-2 px-3 ${
                  bloodType === 'No lo sé'
                    ? 'border-teal-700 bg-teal-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                {bloodType === 'No lo sé' ? (
                  <Check size={13} color="#0f766e" style={{ marginRight: 6 }} />
                ) : null}
                <Text
                  className={`text-xs font-semibold ${
                    bloodType === 'No lo sé' ? 'text-teal-900' : 'text-slate-600'
                  }`}
                >
                  No lo sé con certeza por ahora
                </Text>
              </Pressable>
            </View>

            <View>
              <View className="mb-2 flex-row items-center justify-between">
                <View className="flex-row items-center gap-1.5">
                  <ShieldAlert size={14} color="#0f766e" />
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Alergias o intolerancias
                  </Text>
                </View>
                <Text className="text-[11px] text-slate-400">Opcional</Text>
              </View>

              <View className="mb-2.5 flex-row flex-wrap gap-1.5">
                {QUICK_ALLERGIES.map((tag) => {
                  const selected = isAllergySelected(tag);
                  return (
                    <Pressable
                      key={tag}
                      accessibilityRole="button"
                      disabled={submitting}
                      onPress={() => toggleQuickAllergy(tag)}
                      className={`flex-row items-center gap-1 rounded-xl border px-2.5 py-1.5 ${
                        selected ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      {selected ? (
                        <Check size={12} color="#0f766e" strokeWidth={2.5} />
                      ) : (
                        <Plus size={12} color="#94a3b8" strokeWidth={2.5} />
                      )}
                      <Text
                        className={`text-xs ${
                          selected ? 'font-semibold text-teal-900' : 'font-medium text-slate-600'
                        }`}
                      >
                        {tag}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="min-h-[82px] rounded-xl border border-slate-200 bg-white p-3">
                <TextInput
                  className="min-h-[58px] text-base text-slate-900"
                  multiline
                  textAlignVertical="top"
                  editable={!submitting}
                  placeholder="Ej. Penicilina, frutos secos, intolerancia a la lactosa…"
                  placeholderTextColor="#94a3b8"
                  value={allergies}
                  onChangeText={setAllergies}
                />
              </View>
            </View>
          </View>

          {/* Dual role toggle on Create */}
          {mode === 'create' ? (
            <View className="flex-row items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
              <View className="flex-1 flex-row items-start gap-2.5">
                <Stethoscope size={18} color="#0f766e" style={{ marginTop: 2 }} />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-slate-900">
                    También realizo cuidado diario
                  </Text>
                  <Text className="mt-0.5 text-xs leading-4 text-slate-600">
                    Activa el doble rol (Coordinador + Cuidador) para registrar tomas y tareas.
                  </Text>
                </View>
              </View>
              <Switch
                accessibilityLabel="También realizo tareas de cuidado diario"
                value={alsoCaregiver}
                disabled={submitting}
                onValueChange={setAlsoCaregiver}
                trackColor={{ false: '#cbd5e1', true: '#0f766e' }}
              />
            </View>
          ) : null}

          {error ? (
            <View className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
              <AlertCircle size={18} color="#e11d48" />
              <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mode === 'create' ? 'Crear círculo de cuidado' : 'Guardar cambios'}
            disabled={submitting}
            onPress={() => {
              void handleSubmit();
            }}
            className="min-h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3.5 active:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <ActivityIndicator size="small" color="#ffffff" />
                <Text className="text-base font-bold text-white">
                  {mode === 'create' ? 'Creando círculo…' : 'Guardando cambios…'}
                </Text>
              </>
            ) : (
              <Text className="text-base font-bold text-white">
                {mode === 'create' ? 'Crear círculo de cuidado' : 'Guardar ficha médica'}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

export function ElderlyFormModal({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={rest.onClose}>
      {visible ? (
        <ElderlyFormModalContent key={`${rest.mode}-${rest.elderly?.id ?? 'new'}`} {...rest} />
      ) : null}
    </Modal>
  );
}
