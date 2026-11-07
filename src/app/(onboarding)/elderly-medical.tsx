import { useState } from 'react';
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
import {
  Activity,
  ArrowRight,
  Check,
  Droplet,
  Info,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react-native';
import { OnboardingHeader } from '@/components/onboarding';
import { useOnboardingWizard } from '@/context/OnboardingWizardContext';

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

export default function ElderlyMedicalScreen() {
  const router = useRouter();
  const { draft, setMedicalInfo, clearMedicalInfo } = useOnboardingWizard();

  const [bloodType, setBloodType] = useState<string | null>(draft.bloodType);
  const [allergies, setAllergies] = useState(draft.allergies ?? '');
  const [isFocusedAllergies, setIsFocusedAllergies] = useState(false);

  function handleSelectBloodType(type: string) {
    if (bloodType === type) {
      setBloodType(null);
    } else {
      setBloodType(type);
    }
  }

  function handleUnknownBloodType() {
    if (bloodType === 'No lo sé') {
      setBloodType(null);
    } else {
      setBloodType('No lo sé');
    }
  }

  function isAllergySelected(tag: string): boolean {
    if (!allergies) return false;
    const items = allergies
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return items.includes(tag.toLowerCase());
  }

  function toggleQuickAllergy(tag: string) {
    const items = allergies
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existsIndex = items.findIndex((item) => item.toLowerCase() === tag.toLowerCase());
    let nextItems: string[];
    if (existsIndex >= 0) {
      nextItems = items.filter((_, idx) => idx !== existsIndex);
    } else {
      nextItems = [...items, tag];
    }
    setAllergies(nextItems.join(', '));
  }

  function goNext(skip: boolean) {
    if (skip) {
      clearMedicalInfo();
    } else {
      setMedicalInfo({
        bloodType: bloodType === 'No lo sé' ? null : bloodType,
        allergies: allergies.trim() || null,
      });
    }
    router.push('/my-role' as Href);
  }

  const personName = draft.firstName?.trim() || null;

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
              step={2}
              totalSteps={4}
              icon={Activity}
              title={personName ? `Ficha médica de ${personName}` : 'Información médica'}
              subtitle={
                personName
                  ? `Estos datos de salud estarán visibles en la ficha de emergencia de ${personName} para todo el círculo.`
                  : 'Estos datos estarán visibles en la ficha de emergencia para cualquier cuidador del círculo.'
              }
            />

            {/* Main Form Card */}
            <View className="my-auto w-full gap-4">
              <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                {/* Field: Blood Type */}
                <View className="mb-5">
                  <View className="mb-2 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Droplet size={14} color="#0f766e" />
                      <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Grupo sanguíneo
                      </Text>
                    </View>
                    <View className="rounded-full bg-slate-100 px-2 py-0.5">
                      <Text className="text-[11px] font-medium text-slate-500">Opcional</Text>
                    </View>
                  </View>

                  {/* 4-column Rows for 8 main blood types */}
                  <View className="gap-2">
                    <View className="flex-row gap-2">
                      {BLOOD_ROW_1.map((option) => {
                        const selected = bloodType === option;
                        return (
                          <Pressable
                            key={option}
                            accessibilityRole="button"
                            accessibilityLabel={`Grupo sanguíneo ${option}`}
                            accessibilityState={{ selected }}
                            onPress={() => handleSelectBloodType(option)}
                            style={({ pressed }) => [
                              { transform: [{ scale: pressed ? 0.94 : 1 }] },
                            ]}
                            className={`h-12 flex-1 items-center justify-center rounded-2xl border transition-colors ${
                              selected
                                ? 'border-teal-700 bg-teal-700 shadow-sm shadow-teal-700/25'
                                : 'border-slate-200 bg-slate-50/70 active:bg-slate-100'
                            }`}
                          >
                            <Text
                              className={`text-base font-bold ${
                                selected ? 'text-white' : 'text-slate-700'
                              }`}
                            >
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View className="flex-row gap-2">
                      {BLOOD_ROW_2.map((option) => {
                        const selected = bloodType === option;
                        return (
                          <Pressable
                            key={option}
                            accessibilityRole="button"
                            accessibilityLabel={`Grupo sanguíneo ${option}`}
                            accessibilityState={{ selected }}
                            onPress={() => handleSelectBloodType(option)}
                            style={({ pressed }) => [
                              { transform: [{ scale: pressed ? 0.94 : 1 }] },
                            ]}
                            className={`h-12 flex-1 items-center justify-center rounded-2xl border transition-colors ${
                              selected
                                ? 'border-teal-700 bg-teal-700 shadow-sm shadow-teal-700/25'
                                : 'border-slate-200 bg-slate-50/70 active:bg-slate-100'
                            }`}
                          >
                            <Text
                              className={`text-base font-bold ${
                                selected ? 'text-white' : 'text-slate-700'
                              }`}
                            >
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* "No lo sé con certeza" chip */}
                  <View className="mt-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="No conozco el grupo sanguíneo"
                      accessibilityState={{ selected: bloodType === 'No lo sé' }}
                      onPress={handleUnknownBloodType}
                      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                      className={`flex-row items-center justify-center rounded-2xl border py-2.5 px-4 transition-colors ${
                        bloodType === 'No lo sé'
                          ? 'border-teal-700 bg-teal-50'
                          : 'border-slate-200 bg-slate-50/60 active:bg-slate-100'
                      }`}
                    >
                      {bloodType === 'No lo sé' && (
                        <View className="mr-1.5 h-4 w-4 items-center justify-center rounded-full bg-teal-700">
                          <Check size={11} color="#ffffff" strokeWidth={3} />
                        </View>
                      )}
                      <Text
                        className={`text-xs font-semibold ${
                          bloodType === 'No lo sé' ? 'text-teal-900' : 'text-slate-600'
                        }`}
                      >
                        No lo sé con certeza por ahora
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Field: Allergies */}
                <View>
                  <View className="mb-2 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <ShieldAlert size={14} color="#0f766e" />
                      <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Alergias o intolerancias
                      </Text>
                    </View>
                    <View className="rounded-full bg-slate-100 px-2 py-0.5">
                      <Text className="text-[11px] font-medium text-slate-500">Opcional</Text>
                    </View>
                  </View>

                  {/* Quick suggestion tags */}
                  <View className="mb-2.5 flex-row flex-wrap gap-1.5">
                    {QUICK_ALLERGIES.map((tag) => {
                      const selected = isAllergySelected(tag);
                      return (
                        <Pressable
                          key={tag}
                          accessibilityRole="button"
                          accessibilityLabel={`Añadir alergia ${tag}`}
                          onPress={() => toggleQuickAllergy(tag)}
                          style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.95 : 1 }] }]}
                          className={`flex-row items-center gap-1 rounded-xl border px-2.5 py-1.5 transition-colors ${
                            selected
                              ? 'border-teal-600 bg-teal-50'
                              : 'border-slate-200 bg-slate-50/70 active:bg-slate-100'
                          }`}
                        >
                          {selected ? (
                            <Check size={12} color="#0f766e" strokeWidth={2.5} />
                          ) : (
                            <Plus size={12} color="#94a3b8" strokeWidth={2.5} />
                          )}
                          <Text
                            className={`text-xs font-medium ${
                              selected ? 'font-semibold text-teal-900' : 'text-slate-600'
                            }`}
                          >
                            {tag}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Multiline Input */}
                  <View
                    className={`min-h-[100px] rounded-2xl border p-3.5 transition-colors ${
                      isFocusedAllergies
                        ? 'border-teal-700 bg-white'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <View className="flex-row items-start justify-between">
                      <TextInput
                        className="min-h-[72px] flex-1 text-base text-slate-900"
                        multiline
                        textAlignVertical="top"
                        placeholder="Ej. Penicilina, intolerancia a la lactosa, mariscos…"
                        placeholderTextColor="#94a3b8"
                        value={allergies}
                        onChangeText={setAllergies}
                        onFocus={() => setIsFocusedAllergies(true)}
                        onBlur={() => setIsFocusedAllergies(false)}
                      />
                      {allergies.length > 0 && (
                        <Pressable
                          onPress={() => setAllergies('')}
                          hitSlop={8}
                          className="ml-2 rounded-full bg-slate-200/80 p-1 active:bg-slate-300"
                        >
                          <X size={12} color="#475569" />
                        </Pressable>
                      )}
                    </View>
                  </View>

                  <Text className="mt-1.5 text-[11px] text-slate-400">
                    Indica cualquier alergia a fármacos, alimentos o condiciones relevantes.
                  </Text>
                </View>

                {/* Helpful Context Micro-copy */}
                <View className="mt-4 flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3">
                  <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
                  <Text className="flex-1 text-xs leading-relaxed text-teal-900">
                    Esta información es de referencia médica inmediata. Podrás editarla, adjuntar
                    informes o registrar tratamientos una vez creado el círculo.
                  </Text>
                </View>
              </View>
            </View>

            {/* Bottom Actions */}
            <View className="mt-4 gap-3 pt-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Continuar a tu rol"
                onPress={() => goNext(false)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 active:bg-teal-800"
              >
                <View>
                  <Text className="text-base font-bold text-white">Continuar</Text>
                  <Text className="text-xs text-teal-100/90">Siguiente: Tu rol en el círculo</Text>
                </View>
                <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
                  <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
                </View>
              </Pressable>

              <View className="flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Volver al paso anterior"
                  onPress={() => router.back()}
                  style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                  className="flex-1 flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 active:bg-slate-100"
                >
                  <Text className="text-sm font-semibold text-slate-600">Volver</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Omitir por ahora"
                  onPress={() => goNext(true)}
                  style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                  className="flex-1 flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 active:bg-slate-100"
                >
                  <Text className="text-sm font-semibold text-slate-600">Omitir por ahora</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
