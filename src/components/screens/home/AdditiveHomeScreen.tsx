import { useCallback, useId, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  FilePlus,
  KeyRound,
  Pencil,
  Plus,
  TriangleAlert,
  Users,
} from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '@/auth/AuthContext';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import type { Elderly } from '@/database/models';
import { caregiverHomeSummary } from '@/domain/caregiverHome';
import { formatDoseText } from '@/domain/medication';
import { parseList } from '@/domain/textList';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships } from '@/hooks/useCareMemberships';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { dateToTime, formatTime, isoDateToDate } from '@/utils/time';

type Props = {
  canCoordinate: boolean;
  canCaregive: boolean;
};

function ageInYears(birthDate: string | null): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const birth = new Date(year, month - 1, day);
  const today = new Date();
  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day ||
    birth > today
  ) {
    return null;
  }
  const birthdayPending =
    today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day);
  return today.getFullYear() - year - (birthdayPending ? 1 : 0);
}

function fullName(elderly: Elderly): string {
  return `${elderly.firstName} ${elderly.lastName}`.trim();
}

export default function AdditiveHomeScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const rawGradientId = useId();
  const svgGradientId = `caregiver-person-${rawGradientId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { activeElderly, activeElderlyId, isLoading: elderlyLoading } = useAvailableElderlies();
  const { activeCount: activeMembersCount } = useCareMemberships(
    canCoordinate ? activeElderlyId : null,
  );
  const todayTasks = useTodayTasks({ deleteExpiredRoutines: canCoordinate });
  const { dosesByElderly, isLoading: dosesLoading } = useTodayDoses();

  const [elderlyModalMode, setElderlyModalMode] = useState<'create' | 'edit' | null>(null);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const summary = activeElderly
    ? caregiverHomeSummary(
        activeElderly.id,
        todayTasks.tasks,
        dosesByElderly.get(activeElderly.id) ?? [],
      )
    : null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
  const dateLabel = isoDateToDate(todayTasks.today).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const formattedDate = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);

  const age = activeElderly ? ageInYears(activeElderly.birthDate) : null;
  const allergiesList = parseList(activeElderly?.allergies);
  const initials = activeElderly
    ? `${activeElderly.firstName.trim().charAt(0)}${activeElderly.lastName.trim().charAt(0)}`.toUpperCase() ||
      '?'
    : '';

  const isLoading = elderlyLoading || todayTasks.isLoading || dosesLoading;

  return (
    <View className={ui.screen}>
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <ElderlyFormModal
        visible={elderlyModalMode !== null}
        mode={elderlyModalMode ?? 'edit'}
        elderly={elderlyModalMode === 'edit' ? activeElderly : null}
        onSaved={() =>
          setToast(
            elderlyModalMode === 'create'
              ? 'Nuevo círculo de cuidado creado.'
              : 'Ficha médica actualizada.',
          )
        }
        onClose={() => setElderlyModalMode(null)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(`Te has unido al círculo de ${res.elderlyFirstName}.`)}
        onClose={() => setJoinCircleOpen(false)}
      />

      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title={
            canCaregive ? `${greeting}${user?.firstName ? `, ${user.firstName}` : ''} 👋` : 'Inicio'
          }
          subtitle={canCaregive ? formattedDate : `Estado del cuidado · ${formattedDate}`}
        />

        {isLoading ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando información de cuidado…</Text>
          </View>
        ) : !activeElderly || !summary ? (
          <View className={`${ui.card} gap-3`}>
            <Text className="text-lg font-bold text-slate-900">
              {canCoordinate ? 'Aún no hay una persona asociada' : 'No tienes personas asignadas'}
            </Text>
            <Text className="text-base leading-6 text-slate-500">
              Crea un nuevo círculo de cuidado para un familiar mayor o únete a uno existente con un
              código QR o código temporal.
            </Text>
            <View className="mt-1 flex-row flex-wrap gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Añadir persona mayor"
                onPress={() => setElderlyModalMode('create')}
                className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 active:bg-teal-800"
              >
                <Plus size={16} color="#ffffff" />
                <Text className="text-xs font-bold text-white">Añadir persona</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Unirme con código o QR"
                onPress={() => setJoinCircleOpen(true)}
                className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 active:bg-slate-100"
              >
                <KeyRound size={16} color="#0f766e" />
                <Text className="text-xs font-bold text-slate-800">Unirme (QR / Código)</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            {canCaregive ? (
              <View
                key="caregiver-hero-card"
                collapsable={false}
                className="relative mt-1 overflow-hidden rounded-3xl bg-violet-700"
              >
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 0 }]}>
                  <Svg width="100%" height="100%">
                    <Defs>
                      <LinearGradient id={svgGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <Stop offset="0%" stopColor="#5b21b6" />
                        <Stop offset="100%" stopColor="#7c3aed" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill={`url(#${svgGradientId})`} />
                  </Svg>
                </View>

                <View
                  collapsable={false}
                  className="p-5"
                  style={{ position: 'relative', zIndex: 1 }}
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="flex-1 text-sm font-bold uppercase tracking-wide text-violet-200">
                      {canCoordinate ? 'Cuidando y coordinando hoy' : 'Persona a tu cargo hoy'}
                    </Text>
                    {canCoordinate ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Editar ficha médica de ${fullName(activeElderly)}`}
                        onPress={() => setElderlyModalMode('edit')}
                        className="flex-row items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 active:bg-white/30"
                      >
                        <Pencil size={13} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Editar ficha</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text accessibilityRole="header" className="mt-2 text-2xl font-bold text-white">
                    {fullName(activeElderly)}
                  </Text>

                  <View className="mt-3.5 flex-row flex-wrap gap-2">
                    {age !== null ? (
                      <View className="rounded-full bg-white/20 px-3 py-1.5">
                        <Text className="text-sm font-semibold text-white">{age} años</Text>
                      </View>
                    ) : null}
                    <View className="rounded-full bg-white/20 px-3 py-1.5">
                      <Text className="text-sm font-semibold text-white">
                        {activeElderly.bloodType?.trim()
                          ? `Grupo ${activeElderly.bloodType.trim()}`
                          : 'Grupo sanguíneo: no consta'}
                      </Text>
                    </View>
                    {allergiesList.length ? (
                      allergiesList.map((allergy, index) => (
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

                  {canCoordinate ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Gestionar miembros del círculo de cuidado"
                      onPress={() => router.push('/care-circle')}
                      className="mt-4 min-h-11 flex-row items-center justify-between rounded-2xl bg-white/15 px-4 py-2.5 active:bg-white/25"
                    >
                      <View className="flex-row items-center gap-2.5">
                        <Users size={18} color="#ffffff" />
                        <Text className="text-sm font-bold text-white">
                          Círculo de cuidado
                          {activeMembersCount > 0 ? ` · ${activeMembersCount} activos` : ''}
                        </Text>
                      </View>
                      <ChevronRight size={18} color="#ffffff" />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : (
              <View key="coordinator-hero-card" className={ui.card}>
                <View className="flex-row items-start gap-3">
                  <View className="h-16 w-16 items-center justify-center rounded-full bg-teal-700">
                    <Text className="text-2xl font-bold text-white">{initials}</Text>
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-start justify-between gap-2">
                      <Text
                        accessibilityRole="header"
                        className="flex-1 text-xl font-bold text-slate-900"
                      >
                        {fullName(activeElderly)}
                      </Text>
                      {canCoordinate ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Editar ficha médica de ${fullName(activeElderly)}`}
                          onPress={() => setElderlyModalMode('edit')}
                          className="flex-row items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 active:bg-slate-100"
                        >
                          <Pencil size={13} color="#0f766e" />
                          <Text className="text-xs font-bold text-teal-800">Editar ficha</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View className="mt-2 flex-row flex-wrap gap-2">
                      <View className="rounded-full bg-slate-100 px-3 py-1">
                        <Text className="text-sm font-semibold text-slate-600">
                          {age === null ? 'Edad: no consta' : `${age} años`}
                        </Text>
                      </View>
                      <View className="rounded-full bg-rose-50 px-3 py-1">
                        <Text className="text-sm font-semibold text-rose-700">
                          {activeElderly.bloodType?.trim()
                            ? `Grupo ${activeElderly.bloodType.trim()}`
                            : 'Grupo sanguíneo: no consta'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View className="mt-4 rounded-xl bg-amber-50 p-3">
                  <View className="flex-row items-center gap-2">
                    <TriangleAlert size={18} color="#92400e" />
                    <Text className="text-sm font-bold text-amber-800">Alergias registradas</Text>
                  </View>
                  <Text className="mt-1 text-base leading-6 text-amber-900">
                    {activeElderly.allergies?.trim() || 'No consta información sobre alergias.'}
                  </Text>
                </View>

                {canCoordinate ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Gestionar miembros del círculo de cuidado"
                    onPress={() => router.push('/care-circle')}
                    className="mt-4 min-h-12 flex-row items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 active:bg-teal-100"
                  >
                    <View className="flex-row items-center gap-2.5">
                      <Users size={18} color="#0f766e" />
                      <View>
                        <Text className="text-sm font-bold text-teal-900">
                          Círculo de cuidado y roles
                        </Text>
                        <Text className="text-xs text-teal-700">
                          {activeMembersCount > 0
                            ? `${activeMembersCount} miembros activos · Gestionar equipo`
                            : 'Gestionar miembros y permisos'}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={18} color="#0f766e" />
                  </Pressable>
                ) : null}
              </View>
            )}

            {canCaregive || canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ficha de emergencia de ${fullName(activeElderly)}`}
                accessibilityHint="Datos para urgencias. Funciona sin conexión."
                onPress={() => router.push('/emergency-card')}
                className="min-h-12 flex-row items-center gap-3 rounded-2xl bg-red-700 p-4 active:bg-red-800"
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                  <FilePlus size={24} color="#ffffff" />
                </View>
                <View className="flex-1">
                  <Text className="text-lg font-bold text-white">Ficha de emergencia</Text>
                  <Text className="mt-0.5 text-sm leading-5 text-red-100">
                    Datos para urgencias · Funciona sin conexión
                  </Text>
                </View>
                <ChevronRight size={22} color="#ffffff" />
              </Pressable>
            ) : null}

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
                onPress={() => router.push('/medication')}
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
                <Text className="text-base font-semibold text-teal-800">Ver todas</Text>
                <ArrowRight size={18} color="#0f766e" />
              </Pressable>
            </View>

            {summary.upcomingTasks.length > 0 ? (
              summary.upcomingTasks.map(({ task, title, scheduledTime }) => (
                <View key={task.id} className={`${ui.card} flex-row items-center gap-3`}>
                  <View className="h-11 w-11 items-center justify-center rounded-xl bg-teal-50">
                    <Circle size={22} color="#0f766e" />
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

            {canCaregive ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Abrir bitácora para registrar constantes, incidencias o relevo"
                onPress={() => router.push('/logbook')}
                className={`${ui.card} mt-2 flex-row items-center gap-3 active:bg-slate-50`}
              >
                <View className="h-11 w-11 items-center justify-center rounded-xl bg-teal-50">
                  <BookOpen size={20} color="#0f766e" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-slate-900">Registrar en bitácora</Text>
                  <Text className="text-xs text-slate-500">
                    Constantes vitales, incidencias y audio de traspaso de turno
                  </Text>
                </View>
                <ChevronRight size={20} color="#64748b" />
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
