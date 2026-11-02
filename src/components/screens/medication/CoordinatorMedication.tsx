import { ui } from '@/constants/theme';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import withObservables from '@nozbe/with-observables';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import type { Elderly } from '@/database/models';
import MedicationPanel from './MedicationPanel';

type Props = {
  userId: string;
  elderlies: Elderly[];
};

function CoordinatorMedication({ elderlies }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = elderlies.find((elderly) => elderly.id === selectedId) ?? elderlies[0];

  if (!selected) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-base text-slate-600">
          Todavía no hay adultos mayores en tu familia. Aparecerán aquí cuando se sincronicen.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content} keyboardShouldPersistTaps="handled">
        <MedicationPanel key={selected.id} elderlyId={selected.id}>
          <Text className="mb-2 text-sm font-bold text-slate-600">Adulto mayor</Text>
          <View className="mb-4 flex-row flex-wrap gap-2">
            {elderlies.map((elderly) => {
              const isSelected = elderly.id === selected.id;
              return (
                <Pressable
                  key={elderly.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${elderly.firstName} ${elderly.lastName}`}
                  onPress={() => setSelectedId(elderly.id)}
                  className={`min-h-12 justify-center rounded-xl border px-4 ${
                    isSelected
                      ? 'border-teal-700 bg-teal-700'
                      : 'border-slate-200 bg-white active:bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-base font-bold ${isSelected ? 'text-white' : 'text-slate-800'}`}
                  >
                    {elderly.firstName} {elderly.lastName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </MedicationPanel>
      </ScrollView>
    </View>
  );
}

const enhance = withObservables(['userId'], ({ userId }: { userId: string }) => ({
  elderlies: database
    .get<Elderly>('elderlies')
    .query(Q.where('family_coordinator_id', userId), Q.sortBy('first_name', Q.asc))
    .observe(),
}));

export default enhance(CoordinatorMedication);
