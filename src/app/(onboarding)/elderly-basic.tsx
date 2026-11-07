import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  HeartHandshake,
  Info,
  User,
  X,
} from 'lucide-react-native';
import { OnboardingHeader } from '@/components/onboarding';
import { useOnboardingWizard } from '@/context/OnboardingWizardContext';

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

function parseBirthDate(isoStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [year, month, day] = isoStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (!isNaN(date.getTime())) {
      return date;
    }
  }
  // Default to a typical elderly reference year (1950)
  return new Date(1950, 0, 1);
}

function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function ElderlyBasicScreen() {
  const router = useRouter();
  const { draft, setBasicInfo } = useOnboardingWizard();

  const [firstName, setFirstName] = useState(draft.firstName);
  const [lastName, setLastName] = useState(draft.lastName);
  const [birthDate, setBirthDate] = useState(draft.birthDate ?? '');
  const [error, setError] = useState<string | null>(null);

  const [focusedField, setFocusedField] = useState<'firstName' | 'lastName' | 'birthDate' | null>(
    null,
  );
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);

  const lastNameInputRef = useRef<TextInput>(null);
  const birthDateInputRef = useRef<TextInput>(null);

  function handleBirthDateChange(text: string) {
    setError(null);
    const digitsOnly = text.replace(/\D/g, '');
    if (digitsOnly.length === 8 && !text.includes('-')) {
      const formatted = `${digitsOnly.slice(0, 4)}-${digitsOnly.slice(4, 6)}-${digitsOnly.slice(6, 8)}`;
      setBirthDate(formatted);
      return;
    }
    setBirthDate(text);
  }

  function openDatePicker() {
    if (Platform.OS === 'android' && picker?.DateTimePickerAndroid) {
      const current = parseBirthDate(birthDate);
      picker.DateTimePickerAndroid.open({
        value: current,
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
      birthDateInputRef.current?.focus();
    }
  }

  function handleContinue() {
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedBirth = birthDate.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError('El nombre y los apellidos son obligatorios.');
      return;
    }
    if (trimmedBirth && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedBirth)) {
      setError('Usa el formato de fecha AAAA-MM-DD (ej. 1948-06-15).');
      return;
    }

    setBasicInfo({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      birthDate: trimmedBirth || null,
    });
    router.push('/elderly-medical' as Href);
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="w-full max-w-lg flex-1 self-center justify-between px-5 py-4">
            {/* Top Brand & Navigation Header */}
            <OnboardingHeader
              step={1}
              totalSteps={4}
              icon={HeartHandshake}
              title="¿A quién vamos a cuidar?"
              subtitle="Empezamos creando la ficha del adulto mayor para organizar su círculo familiar y asistencia."
            />

            {/* Main Form Card */}
            <View className="my-auto w-full gap-4">
              <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                {/* Field: First Name */}
                <View className="mb-4">
                  <View className="mb-1.5 flex-row items-center justify-between">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Nombre <Text className="text-teal-700">*</Text>
                    </Text>
                  </View>
                  <View
                    className={`flex-row items-center rounded-2xl border px-3.5 py-3 transition-colors ${
                      focusedField === 'firstName'
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <User
                      size={18}
                      color={focusedField === 'firstName' ? '#0f766e' : '#94a3b8'}
                      style={{ marginRight: 10 }}
                    />
                    <TextInput
                      className="flex-1 text-base text-slate-900"
                      placeholder="María"
                      placeholderTextColor="#94a3b8"
                      value={firstName}
                      onChangeText={(val) => {
                        setFirstName(val);
                        if (error) setError(null);
                      }}
                      onFocus={() => setFocusedField('firstName')}
                      onBlur={() => setFocusedField(null)}
                      autoComplete="given-name"
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => lastNameInputRef.current?.focus()}
                    />
                    {firstName.length > 0 && (
                      <Pressable
                        onPress={() => setFirstName('')}
                        hitSlop={8}
                        className="rounded-full bg-slate-200/80 p-1 active:bg-slate-300"
                      >
                        <X size={12} color="#475569" />
                      </Pressable>
                    )}
                  </View>
                </View>

                {/* Field: Last Name */}
                <View className="mb-4">
                  <View className="mb-1.5 flex-row items-center justify-between">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Apellidos <Text className="text-teal-700">*</Text>
                    </Text>
                  </View>
                  <View
                    className={`flex-row items-center rounded-2xl border px-3.5 py-3 transition-colors ${
                      focusedField === 'lastName'
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <User
                      size={18}
                      color={focusedField === 'lastName' ? '#0f766e' : '#94a3b8'}
                      style={{ marginRight: 10 }}
                    />
                    <TextInput
                      ref={lastNameInputRef}
                      className="flex-1 text-base text-slate-900"
                      placeholder="López García"
                      placeholderTextColor="#94a3b8"
                      value={lastName}
                      onChangeText={(val) => {
                        setLastName(val);
                        if (error) setError(null);
                      }}
                      onFocus={() => setFocusedField('lastName')}
                      onBlur={() => setFocusedField(null)}
                      autoComplete="family-name"
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => birthDateInputRef.current?.focus()}
                    />
                    {lastName.length > 0 && (
                      <Pressable
                        onPress={() => setLastName('')}
                        hitSlop={8}
                        className="rounded-full bg-slate-200/80 p-1 active:bg-slate-300"
                      >
                        <X size={12} color="#475569" />
                      </Pressable>
                    )}
                  </View>
                </View>

                {/* Field: Birth Date (Optional) */}
                <View>
                  <View className="mb-1.5 flex-row items-center justify-between">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Fecha de nacimiento
                    </Text>
                    <View className="rounded-full bg-slate-100 px-2 py-0.5">
                      <Text className="text-[11px] font-medium text-slate-500">Opcional</Text>
                    </View>
                  </View>
                  <View
                    className={`flex-row items-center rounded-2xl border px-3.5 py-3 transition-colors ${
                      focusedField === 'birthDate'
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <Calendar
                      size={18}
                      color={focusedField === 'birthDate' ? '#0f766e' : '#94a3b8'}
                      style={{ marginRight: 10 }}
                    />
                    <TextInput
                      ref={birthDateInputRef}
                      className="flex-1 text-base text-slate-900"
                      placeholder="AAAA-MM-DD"
                      placeholderTextColor="#94a3b8"
                      value={birthDate}
                      onChangeText={handleBirthDateChange}
                      onFocus={() => setFocusedField('birthDate')}
                      onBlur={() => setFocusedField(null)}
                      autoCapitalize="none"
                      keyboardType="numbers-and-punctuation"
                      returnKeyType="done"
                      onSubmitEditing={handleContinue}
                    />
                    <View className="flex-row items-center gap-1.5">
                      {birthDate.length > 0 && (
                        <Pressable
                          onPress={() => setBirthDate('')}
                          hitSlop={8}
                          className="rounded-full bg-slate-200/80 p-1 active:bg-slate-300"
                        >
                          <X size={12} color="#475569" />
                        </Pressable>
                      )}
                      {picker && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Abrir calendario"
                          onPress={openDatePicker}
                          hitSlop={6}
                          className="rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1 active:bg-teal-100"
                        >
                          <Text className="text-xs font-semibold text-teal-800">Calendario</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>

                  <Text className="mt-1.5 text-[11px] text-slate-400">
                    Formato: AAAA-MM-DD (ej. 1948-06-15) o pulsa Calendario.
                  </Text>

                  {/* iOS Inline Picker if open */}
                  {Platform.OS === 'ios' && isIosPickerOpen && picker?.default && (
                    <View className="mt-3 rounded-2xl border border-teal-100 bg-teal-50/50 p-3">
                      <View className="flex-row items-center justify-between pb-2 border-b border-teal-100/60">
                        <Text className="text-xs font-semibold text-teal-800">
                          Seleccionar fecha
                        </Text>
                        <Pressable
                          onPress={() => setIosPickerOpen(false)}
                          className="rounded-lg bg-teal-700 px-3 py-1 active:bg-teal-800"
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
                        onChange={(event: DateTimePickerEvent, selectedDate?: Date) => {
                          if (selectedDate) {
                            setBirthDate(toIsoDateString(selectedDate));
                            setError(null);
                          }
                        }}
                      />
                    </View>
                  )}
                </View>

                {/* Helpful Context Micro-copy */}
                <View className="mt-4 flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3">
                  <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
                  <Text className="flex-1 text-xs leading-relaxed text-teal-900">
                    Esta información será la base de la ficha médica y de emergencia compartida con
                    los cuidadores del círculo.
                  </Text>
                </View>
              </View>

              {/* Error Banner */}
              {error && (
                <View className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
                  <AlertCircle size={18} color="#e11d48" />
                  <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
                </View>
              )}
            </View>

            {/* Bottom Actions */}
            <View className="mt-4 gap-3 pt-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Continuar a información médica"
                onPress={handleContinue}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 active:bg-teal-800"
              >
                <View>
                  <Text className="text-base font-bold text-white">Continuar</Text>
                  <Text className="text-xs text-teal-100/90">Siguiente: Información médica</Text>
                </View>
                <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
                  <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Volver"
                onPress={() => router.back()}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 active:bg-slate-100"
              >
                <Text className="text-sm font-semibold text-slate-600">Volver</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
