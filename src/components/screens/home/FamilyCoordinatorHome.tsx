import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Q } from '@nozbe/watermelondb';
import { TriangleAlert } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { SelectField } from '@/components/screens/medication/SelectField';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { database } from '@/database';
import type { Elderly } from '@/database/models';

type HomeState = {
  coordinatorId: string;
  elderlies: Elderly[];
  error: string | null;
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

export default function FamilyCoordinatorHome() {
  const { user } = useAuth();
  const coordinatorId = user?.role === 'FAMILY_COORDINATOR' ? user.userId : null;
  const [loaded, setLoaded] = useState<HomeState | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!coordinatorId) return undefined;
    const subscription = database
      .get<Elderly>('elderlies')
      .query(Q.where('family_coordinator_id', coordinatorId), Q.sortBy('created_at', Q.asc))
      .observeWithColumns([
        'family_coordinator_id',
        'first_name',
        'last_name',
        'birth_date',
        'blood_type',
        'allergies',
      ])
      .subscribe({
        next: (elderlies) => setLoaded({ coordinatorId, elderlies, error: null }),
        error: () =>
          setLoaded({
            coordinatorId,
            elderlies: [],
            error: 'No se ha podido cargar la información de las personas a tu cuidado.',
          }),
      });
    return () => subscription.unsubscribe();
  }, [coordinatorId]);

  // Never render records emitted for a previous signed-in coordinator.
  const current = loaded?.coordinatorId === coordinatorId ? loaded : null;
  const elderlies = current?.elderlies ?? [];
  const selected = elderlies.find((elderly) => elderly.id === selectedId) ?? elderlies[0];
  const age = selected ? ageInYears(selected.birthDate) : null;
  const allergies = selected?.allergies?.trim();
  const initials = selected
    ? `${selected.firstName.trim().charAt(0)}${selected.lastName.trim().charAt(0)}`.toUpperCase()
    : '';

  return (
    <View className={ui.screen}>
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading title="Inicio" subtitle="Las personas a tu cuidado." />

        {!current ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando información…</Text>
          </View>
        ) : current.error ? (
          <Text
            accessibilityRole="alert"
            className="rounded-xl bg-red-50 p-4 text-base text-red-700"
          >
            {current.error}
          </Text>
        ) : !selected ? (
          <View className={ui.card}>
            <Text className="text-lg font-bold text-slate-900">
              Aún no hay una persona asociada
            </Text>
            <Text className="mt-2 text-base leading-6 text-slate-500">
              La ficha aparecerá aquí cuando haya una persona mayor vinculada a tu cuenta y sus
              datos se hayan sincronizado.
            </Text>
          </View>
        ) : (
          <>
            {elderlies.length > 1 ? (
              <SelectField
                label="Persona a tu cuidado"
                value={selected.id}
                options={elderlies.map((elderly) => ({
                  value: elderly.id,
                  label: fullName(elderly),
                }))}
                onChange={setSelectedId}
              />
            ) : null}

            <View className={ui.card}>
              <View className="flex-row items-center gap-3">
                <View className="h-16 w-16 items-center justify-center rounded-full bg-teal-700">
                  <Text className="text-2xl font-bold text-white">{initials}</Text>
                </View>
                <View className="flex-1">
                  <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
                    {fullName(selected)}
                  </Text>
                  <View className="mt-2 flex-row flex-wrap gap-2">
                    <View className="rounded-full bg-slate-100 px-3 py-1">
                      <Text className="text-sm font-semibold text-slate-600">
                        {age === null ? 'Edad: no consta' : `${age} años`}
                      </Text>
                    </View>
                    <View className="rounded-full bg-rose-50 px-3 py-1">
                      <Text className="text-sm font-semibold text-rose-700">
                        {selected.bloodType?.trim()
                          ? `Grupo ${selected.bloodType.trim()}`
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
                  {allergies || 'No consta información sobre alergias.'}
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
