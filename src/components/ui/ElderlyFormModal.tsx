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
  Activity,
  AlertCircle,
  Calendar,
  Check,
  CreditCard,
  Droplet,
  HeartHandshake,
  Phone,
  Plus,
  ShieldAlert,
  Stethoscope,
  User,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { createCircle, isApiError, updateElderly } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import type { Elderly } from '@/database/models';
import { syncDatabase } from '@/database/sync';
import { toTelUri } from '@/domain/emergencyCard';
import { joinList, listIncludes, parseList, toggleListItem } from '@/domain/textList';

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

const QUICK_PATHOLOGIES = [
  'Hipertensión arterial',
  'Diabetes tipo 2',
  'Insuficiencia cardiaca',
  'EPOC',
  'Alzheimer / demencia',
  'Artrosis',
] as const;

const TOTAL_STEPS = 2;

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

/** Empty or whitespace-only text is sent as null. */
function orNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

type Props = {
  visible: boolean;
  mode: 'create' | 'edit';
  elderly?: Elderly | null;
  onSaved?: (elderlyId: string) => void;
  onClose: () => void;
};

function FieldLabel({
  label,
  required = false,
  optional = false,
  icon: Icon,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <View className="mb-1.5 flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
        {Icon ? <Icon size={14} color="#0f766e" /> : null}
        <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
          {label}
          {required ? <Text className="text-teal-700"> *</Text> : null}
        </Text>
      </View>
      {optional ? <Text className="text-[11px] text-slate-400">Opcional</Text> : null}
    </View>
  );
}

/** Quick chips plus free items that can be added and removed. Stored as a comma-separated list. */
function ChipListField({
  label,
  icon,
  quickOptions,
  items,
  onChange,
  draft,
  onDraftChange,
  placeholder,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  quickOptions: readonly string[];
  items: string[];
  onChange: (items: string[]) => void;
  /** Text typed but not added yet; owned by the form so it survives "Atrás" and is saved. */
  draft: string;
  onDraftChange: (draft: string) => void;
  placeholder: string;
  disabled: boolean;
}) {
  const customItems = items.filter((item) => !listIncludes(quickOptions, item));

  function addDraft() {
    const additions = parseList(draft);
    if (additions.length === 0) return;
    onChange(parseList(joinList([...items, ...additions])));
    onDraftChange('');
  }

  return (
    <View>
      <FieldLabel label={label} icon={icon} optional />

      <View className="mb-2.5 flex-row flex-wrap gap-1.5">
        {quickOptions.map((tag) => {
          const selected = listIncludes(items, tag);
          return (
            <Pressable
              key={tag}
              accessibilityRole="button"
              accessibilityLabel={`${selected ? 'Quitar' : 'Añadir'} ${tag}`}
              accessibilityState={{ selected }}
              disabled={disabled}
              onPress={() => onChange(toggleListItem(items, tag))}
              className={`min-h-9 flex-row items-center gap-1 rounded-xl border px-2.5 py-1.5 ${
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
        {customItems.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${item}`}
            disabled={disabled}
            onPress={() => onChange(toggleListItem(items, item))}
            className="min-h-9 flex-row items-center gap-1 rounded-xl border border-teal-600 bg-teal-50 px-2.5 py-1.5"
          >
            <Text className="text-xs font-semibold text-teal-900">{item}</Text>
            <X size={12} color="#0f766e" strokeWidth={2.5} />
          </Pressable>
        ))}
      </View>

      <View className="flex-row items-center gap-2">
        <TextInput
          className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-slate-900"
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor="#94a3b8"
          value={draft}
          onChangeText={onDraftChange}
          onSubmitEditing={addDraft}
          returnKeyType="done"
          blurOnSubmit={false}
          accessibilityLabel={`Añadir otra opción a ${label.toLowerCase()}`}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Añadir a ${label.toLowerCase()}`}
          disabled={disabled || !draft.trim()}
          onPress={addDraft}
          className="min-h-11 flex-row items-center gap-1 rounded-xl bg-teal-700 px-3.5 active:bg-teal-800 disabled:opacity-40"
        >
          <Plus size={16} color="#ffffff" />
          <Text className="text-sm font-bold text-white">Añadir</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ElderlyFormModalContent({
  mode,
  elderly = null,
  onSaved,
  onClose,
}: Omit<Props, 'visible'>) {
  const { updateAuthenticatedUser } = useAuth();
  const activeElderlyContext = useOptionalActiveElderly();
  const initial = mode === 'edit' ? elderly : null;

  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: identification
  const [firstName, setFirstName] = useState(initial?.firstName ?? '');
  const [lastName, setLastName] = useState(initial?.lastName ?? '');
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '');
  const [bloodType, setBloodType] = useState<string | null>(initial?.bloodType ?? null);
  const [sipNumber, setSipNumber] = useState(initial?.sipNumber ?? '');

  // Step 2: medical data
  const [allergies, setAllergies] = useState<string[]>(() => parseList(initial?.allergies));
  const [pathologies, setPathologies] = useState<string[]>(() => parseList(initial?.pathologies));
  const [allergyDraft, setAllergyDraft] = useState('');
  const [pathologyDraft, setPathologyDraft] = useState('');
  const [doctorName, setDoctorName] = useState(initial?.doctorName ?? '');
  const [doctorPhone, setDoctorPhone] = useState(initial?.doctorPhone ?? '');
  const [alsoCaregiver, setAlsoCaregiver] = useState(true);

  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sipError, setSipError] = useState<string | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const lastNameRef = useRef<TextInput>(null);
  const birthDateRef = useRef<TextInput>(null);
  const sipRef = useRef<TextInput>(null);
  const doctorPhoneRef = useRef<TextInput>(null);

  function handleBirthDateChange(text: string) {
    setError(null);
    const digitsOnly = text.replace(/\D/g, '');
    if (digitsOnly.length === 8 && !text.includes('-')) {
      setBirthDate(`${digitsOnly.slice(0, 4)}-${digitsOnly.slice(4, 6)}-${digitsOnly.slice(6, 8)}`);
      return;
    }
    setBirthDate(text);
  }

  function handleSipChange(text: string) {
    setSipNumber(text);
    setSipError(/^\d*$/.test(text.trim()) ? null : 'El Nº SIP solo puede contener dígitos.');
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

  /** Validates step 1; returns an error message or null. */
  function validateIdentification(): string | null {
    if (!firstName.trim() || !lastName.trim()) {
      return 'El nombre y los apellidos son obligatorios.';
    }
    const trimmedBirth = birthDate.trim();
    if (trimmedBirth && !isValidPastOrPresentIsoDate(trimmedBirth)) {
      return 'Introduce una fecha de nacimiento válida en formato AAAA-MM-DD.';
    }
    if (!/^\d*$/.test(sipNumber.trim())) {
      return 'El Nº SIP solo puede contener dígitos.';
    }
    return null;
  }

  function goToStep(next: 1 | 2) {
    setError(null);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function handleNext() {
    const message = validateIdentification();
    if (message) {
      setError(message);
      return;
    }
    goToStep(2);
  }

  async function handleSubmit() {
    const identificationError = validateIdentification();
    if (identificationError) {
      goToStep(1);
      setError(identificationError);
      return;
    }
    const phone = orNull(doctorPhone);
    if (phone && !toTelUri(phone)) {
      setError('Introduce un teléfono válido para el médico de cabecera.');
      return;
    }

    const fields = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      birthDate: orNull(birthDate),
      bloodType: bloodType === 'No lo sé' ? null : bloodType,
      allergies: joinList([...allergies, allergyDraft]),
      sipNumber: orNull(sipNumber),
      pathologies: joinList([...pathologies, pathologyDraft]),
      doctorName: orNull(doctorName),
      doctorPhone: phone,
    };

    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        const response = await createCircle({ ...fields, alsoCaregiver });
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
        await updateElderly(elderly.id, fields);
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

  const stepTitle = step === 1 ? 'Datos identificativos' : 'Datos médicos';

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
            className="h-11 w-11 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
          >
            <X size={20} color="#475569" />
          </Pressable>
        </View>

        <View
          className="mt-4 gap-2"
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Paso ${step} de ${TOTAL_STEPS}: ${stepTitle}`}
          accessibilityValue={{ min: 1, max: TOTAL_STEPS, now: step }}
        >
          <View className="flex-row items-baseline justify-between">
            <Text className="text-base font-bold text-slate-900">{stepTitle}</Text>
            <Text className="text-xs font-semibold text-teal-800">
              Paso {step} de {TOTAL_STEPS}
            </Text>
          </View>
          <View className="flex-row gap-1.5">
            {[1, 2].map((index) => (
              <View
                key={index}
                className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-teal-700' : 'bg-slate-200'}`}
              />
            ))}
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          className="mt-4"
          contentContainerClassName="gap-4 pb-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 1 ? (
            <View className="gap-3 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
              <View>
                <FieldLabel label="Nombre" required />
                <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <User size={17} color="#64748b" style={{ marginRight: 8 }} />
                  <TextInput
                    className="flex-1 text-base text-slate-900"
                    placeholder="María"
                    placeholderTextColor="#94a3b8"
                    value={firstName}
                    editable={!submitting}
                    accessibilityLabel="Nombre"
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
                <FieldLabel label="Apellidos" required />
                <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <User size={17} color="#64748b" style={{ marginRight: 8 }} />
                  <TextInput
                    ref={lastNameRef}
                    className="flex-1 text-base text-slate-900"
                    placeholder="López García"
                    placeholderTextColor="#94a3b8"
                    value={lastName}
                    editable={!submitting}
                    accessibilityLabel="Apellidos"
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
                <FieldLabel label="Fecha de nacimiento" optional />
                <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <Calendar size={17} color="#64748b" style={{ marginRight: 8 }} />
                  <TextInput
                    ref={birthDateRef}
                    className="flex-1 text-base text-slate-900"
                    placeholder="AAAA-MM-DD"
                    placeholderTextColor="#94a3b8"
                    value={birthDate}
                    editable={!submitting}
                    accessibilityLabel="Fecha de nacimiento"
                    onChangeText={handleBirthDateChange}
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    returnKeyType="next"
                    onSubmitEditing={() => sipRef.current?.focus()}
                  />
                  {birthDate.length > 0 && !submitting ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Borrar fecha de nacimiento"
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

              <View>
                <FieldLabel label="Grupo sanguíneo" icon={Droplet} optional />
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
                  className={`mt-2 min-h-11 flex-row items-center justify-center rounded-xl border py-2 px-3 ${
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
                <FieldLabel label="Nº SIP" icon={CreditCard} optional />
                <View
                  className={`flex-row items-center rounded-xl border bg-white px-3.5 py-2.5 ${
                    sipError ? 'border-rose-300' : 'border-slate-200'
                  }`}
                >
                  <TextInput
                    ref={sipRef}
                    className="flex-1 text-base tracking-wider text-slate-900"
                    placeholder="Número de la tarjeta sanitaria"
                    placeholderTextColor="#94a3b8"
                    value={sipNumber}
                    editable={!submitting}
                    accessibilityLabel="Número SIP"
                    accessibilityHint="Solo dígitos"
                    onChangeText={handleSipChange}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={20}
                    returnKeyType="next"
                    onSubmitEditing={handleNext}
                  />
                </View>
                {sipError ? (
                  <Text accessibilityLiveRegion="polite" className="mt-1 text-xs text-rose-700">
                    {sipError}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : (
            <>
              <View className="gap-4 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                <ChipListField
                  label="Alergias o intolerancias"
                  icon={ShieldAlert}
                  quickOptions={QUICK_ALLERGIES}
                  items={allergies}
                  onChange={setAllergies}
                  draft={allergyDraft}
                  onDraftChange={setAllergyDraft}
                  placeholder="Otra alergia…"
                  disabled={submitting}
                />
                <ChipListField
                  label="Patologías conocidas"
                  icon={Activity}
                  quickOptions={QUICK_PATHOLOGIES}
                  items={pathologies}
                  onChange={setPathologies}
                  draft={pathologyDraft}
                  onDraftChange={setPathologyDraft}
                  placeholder="Otra patología…"
                  disabled={submitting}
                />
              </View>

              <View className="gap-3 rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                <View className="flex-row items-center gap-1.5">
                  <Stethoscope size={14} color="#0f766e" />
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Médico de cabecera
                  </Text>
                </View>
                <View>
                  <FieldLabel label="Nombre" optional />
                  <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <User size={17} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      className="flex-1 text-base text-slate-900"
                      placeholder="Dra. Lucía Navarro"
                      placeholderTextColor="#94a3b8"
                      value={doctorName}
                      editable={!submitting}
                      accessibilityLabel="Nombre del médico de cabecera"
                      onChangeText={setDoctorName}
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => doctorPhoneRef.current?.focus()}
                    />
                  </View>
                </View>
                <View>
                  <FieldLabel label="Teléfono" optional />
                  <View className="flex-row items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <Phone size={17} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                      ref={doctorPhoneRef}
                      className="flex-1 text-base text-slate-900"
                      placeholder="96 555 01 23"
                      placeholderTextColor="#94a3b8"
                      value={doctorPhone}
                      editable={!submitting}
                      accessibilityLabel="Teléfono del médico de cabecera"
                      onChangeText={(val) => {
                        setDoctorPhone(val);
                        if (error) setError(null);
                      }}
                      keyboardType="phone-pad"
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </View>
                </View>
              </View>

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
            </>
          )}

          {error ? (
            <View
              accessibilityRole="alert"
              className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5"
            >
              <AlertCircle size={18} color="#e11d48" />
              <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
            </View>
          ) : null}

          <View className="flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step === 1 ? 'Cancelar' : 'Volver al paso anterior'}
              disabled={submitting}
              onPress={step === 1 ? onClose : () => goToStep(1)}
              className="min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3.5 active:bg-slate-100 disabled:opacity-60"
            >
              <Text className="text-base font-bold text-slate-700">
                {step === 1 ? 'Cancelar' : 'Atrás'}
              </Text>
            </Pressable>

            {step === 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Siguiente: datos médicos"
                disabled={submitting}
                onPress={handleNext}
                className="min-h-12 flex-1 items-center justify-center rounded-2xl bg-teal-700 px-4 py-3.5 active:bg-teal-800 disabled:opacity-60"
              >
                <Text className="text-base font-bold text-white">Siguiente</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  mode === 'create' ? 'Guardar y crear círculo de cuidado' : 'Guardar ficha médica'
                }
                disabled={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
                className="min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-teal-700 px-4 py-3.5 active:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? <ActivityIndicator size="small" color="#ffffff" /> : null}
                <Text className="text-base font-bold text-white">
                  {submitting ? 'Guardando…' : 'Guardar'}
                </Text>
              </Pressable>
            )}
          </View>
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
