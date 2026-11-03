import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  TriangleAlert,
} from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '@/auth/AuthContext';
import { SelectField } from '@/components/screens/medication/SelectField';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { caregiverHomeSummary } from '@/domain/caregiverHome';
import { formatDoseText } from '@/domain/medication';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { dateToTime, formatTime, isoDateToDate } from '@/utils/time';

export default function CaregiverHome() {
  const { user } = useAuth();
  const router = useRouter();
  const todayTasks = useTodayTasks();
  const { elderlies, dosesByElderly, isLoading: dosesLoading } = useTodayDoses();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = elderlies.find((elderly) => elderly.id === selectedId) ?? elderlies[0];
  const summary = selected
    ? caregiverHomeSummary(selected.id, todayTasks.tasks, dosesByElderly.get(selected.id) ?? [])
    : null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  const dateLabel = isoDateToDate(todayTasks.today).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const allergies = selected?.allergies
    ?.split(/[,;\n]+/)
    .map((allergy) => allergy.trim())
    .filter(Boolean);

  function openMedication() {
    if (selected) {
      router.push({ pathname: '/medication', params: { elderlyId: selected.id } });
    }
  }

  return (
    <View className={ui.screen}>
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title={`${greeting}${user?.firstName ? `, ${user.firstName}` : ''} 👋`}
          subtitle={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
        />

        {todayTasks.isLoading || dosesLoading ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando tus cuidados de hoy…</Text>
          </View>
        ) : !selected || !summary ? (
          <View className={ui.card}>
            <Text className="text-lg font-bold text-slate-900">No tienes personas asignadas</Text>
            <Text className="mt-2 text-base leading-6 text-slate-500">
              Cuando tengas una asignación y sus datos se hayan sincronizado, verás aquí a la
              persona a tu cargo y los cuidados de hoy.
            </Text>
          </View>
        ) : (
          <>
            {elderlies.length > 1 ? (
              <SelectField
                label="Persona a tu cargo"
                value={selected.id}
                options={elderlies.map((elderly) => ({
                  value: elderly.id,
                  label: `${elderly.firstName} ${elderly.lastName}`.trim(),
                }))}
                onChange={setSelectedId}
              />
            ) : null}

            <View className="mt-2 overflow-hidden rounded-3xl bg-violet-700 p-5">
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient id="caregiver-person" x1="0%" y1="0%" x2="100%" y2="100%">
                      <Stop offset="0%" stopColor="#5b21b6" />
                      <Stop offset="100%" stopColor="#7c3aed" />
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#caregiver-person)" />
                </Svg>
              </View>
              <Text className="text-sm font-bold uppercase tracking-wide text-violet-200">
                Persona a tu cargo hoy
              </Text>
              <Text accessibilityRole="header" className="mt-3 text-2xl font-bold text-white">
                {`${selected.firstName} ${selected.lastName}`.trim()}
              </Text>
              <View className="mt-4 flex-row flex-wrap gap-2">
                <View className="rounded-full bg-white/20 px-3 py-1.5">
                  <Text className="text-sm font-semibold text-white">
                    {selected.bloodType?.trim()
                      ? `Grupo ${selected.bloodType.trim()}`
                      : 'Grupo sanguíneo: no consta'}
                  </Text>
                </View>
                {allergies?.length ? (
                  allergies.map((allergy, index) => (
                    <View
                      key={`${allergy}-${index}`}
                      className="flex-row items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5"
                    >
                      <TriangleAlert size={15} color="#ffffff" />
                      <Text className="shrink text-sm font-semibold text-white">
                        Alergias: {allergy}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text className="text-sm leading-6 text-violet-100">
                    Alergias: no consta información.
                  </Text>
                )}
              </View>
            </View>

            {todayTasks.error ? (
              <Text
                accessibilityRole="alert"
                className="rounded-xl bg-red-50 p-3 text-base text-red-700"
              >
                {todayTasks.error}
              </Text>
            ) : null}

            <View className="mt-3 gap-3">
              <View className="flex-row items-center justify-between gap-3">
                <Text
                  accessibilityRole="header"
                  className="text-base font-semibold uppercase text-slate-600"
                >
                  Progreso del día
                </Text>
                <Text
                  accessibilityLabel={`${summary.completed} de ${summary.total} actividades completadas`}
                  className="text-lg font-bold text-slate-900"
                >
                  {summary.completed}/{summary.total}
                </Text>
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: summary.percent }}
                accessibilityLabel="Actividades completadas hoy"
                className="h-2.5 overflow-hidden rounded-full bg-slate-200"
              >
                <View
                  className="h-full rounded-full bg-teal-700"
                  style={{ width: `${summary.percent}%` }}
                />
              </View>
              {summary.total === 0 ? (
                <Text className="text-base text-slate-500">
                  Hoy no hay actividades programadas.
                </Text>
              ) : null}
            </View>

            {summary.pendingDose ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Abre la medicación de esta persona"
                className="mt-3 flex-row items-center gap-3 rounded-2xl border border-amber-300 bg-amber-100 p-4 active:bg-amber-200"
                onPress={openMedication}
              >
                <Clock3 size={26} color="#b45309" />
                <View className="flex-1">
                  <Text className="text-base font-bold text-amber-900">Medicación pendiente</Text>
                  <Text className="mt-1 text-base leading-6 text-amber-800">
                    {summary.pendingDose.medication?.name ?? 'Medicamento no disponible'} ·{' '}
                    {dateToTime(new Date(summary.pendingDose.scheduledTime))} ·{' '}
                    {formatDoseText(
                      summary.pendingDose.prescription.doseAmount,
                      summary.pendingDose.prescription.doseUnit,
                    )}
                  </Text>
                  {summary.pendingDoseCount > 1 ? (
                    <Text className="mt-1 text-sm text-amber-800">
                      {summary.pendingDoseCount} tomas pendientes hoy
                    </Text>
                  ) : null}
                </View>
                <ChevronRight size={22} color="#b45309" />
              </Pressable>
            ) : (
              <View className="mt-3 flex-row items-center gap-3 rounded-2xl bg-teal-50 p-4">
                <Check size={22} color={colors.primary} />
                <Text className="flex-1 text-base font-semibold text-teal-800">
                  No hay tomas pendientes hoy.
                </Text>
              </View>
            )}

            <View className="mt-3 flex-row flex-wrap items-center justify-between gap-2">
              <Text
                accessibilityRole="header"
                className="text-base font-semibold uppercase text-slate-600"
              >
                Próximas tareas
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver todas las actividades"
                className="min-h-12 flex-row items-center justify-center gap-1 px-2"
                onPress={() => router.push('/activities')}
              >
                <Text className="text-base font-semibold text-violet-700">Ver todas</Text>
                <ArrowRight size={18} color="#7c3aed" />
              </Pressable>
            </View>
            {summary.upcomingTasks.length > 0 ? (
              summary.upcomingTasks.map(({ task, title, scheduledTime }) => (
                <View key={task.id} className={`${ui.card} flex-row items-center gap-3`}>
                  <View className="h-11 w-11 items-center justify-center rounded-xl bg-violet-100">
                    <Circle size={22} color="#7c3aed" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-slate-900">{title}</Text>
                    <Text className="mt-1 text-base text-slate-500">
                      Pendiente{scheduledTime ? ` · ${formatTime(scheduledTime)}` : ' · Sin hora'}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <Text className="rounded-2xl bg-white p-4 text-base leading-6 text-slate-500">
                {summary.total > 0
                  ? 'No quedan tareas pendientes para hoy.'
                  : 'Las tareas aparecerán aquí cuando estén programadas.'}
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
