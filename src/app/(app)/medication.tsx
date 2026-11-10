import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CheckCircle2, Settings2 } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import CaregiverMedication from '@/components/screens/medication/CaregiverMedication';
import CoordinatorMedication from '@/components/screens/medication/CoordinatorMedication';
import { colors } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';

type MedicationTab = 'TODAY_INTAKES' | 'PRESCRIPTIONS';

export default function MedicationScreen() {
  const { user } = useAuth();
  const { activeElderlyId, canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const [activeTab, setActiveTab] = useState<MedicationTab>('TODAY_INTAKES');

  if (!user || isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Cargando medicación...</Text>
      </View>
    );
  }

  // Dual role (Coordinator + Caregiver): additive interface without changing role
  if (canCoordinate && canCaregive) {
    const modeTabs = (
      <View className="flex-row rounded-2xl border border-slate-200 bg-slate-100 p-1">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'TODAY_INTAKES' }}
          onPress={() => setActiveTab('TODAY_INTAKES')}
          className={`min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 ${
            activeTab === 'TODAY_INTAKES' ? 'bg-teal-700' : 'bg-transparent'
          }`}
        >
          <CheckCircle2 size={16} color={activeTab === 'TODAY_INTAKES' ? '#ffffff' : '#475569'} />
          <Text
            className={`text-sm font-bold ${
              activeTab === 'TODAY_INTAKES' ? 'text-white' : 'text-slate-600'
            }`}
          >
            Tomas de hoy
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'PRESCRIPTIONS' }}
          onPress={() => setActiveTab('PRESCRIPTIONS')}
          className={`min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 ${
            activeTab === 'PRESCRIPTIONS' ? 'bg-teal-700' : 'bg-transparent'
          }`}
        >
          <Settings2 size={16} color={activeTab === 'PRESCRIPTIONS' ? '#ffffff' : '#475569'} />
          <Text
            className={`text-sm font-bold ${
              activeTab === 'PRESCRIPTIONS' ? 'text-white' : 'text-slate-600'
            }`}
          >
            Configurar pautas
          </Text>
        </Pressable>
      </View>
    );

    if (activeTab === 'PRESCRIPTIONS') {
      return <CoordinatorMedication headerSlot={modeTabs} showAdherenceSummary={false} />;
    }

    return (
      <CaregiverMedication
        key={`${user.userId}:${activeElderlyId ?? 'none'}`}
        caregiverId={user.userId}
        headerSlot={modeTabs}
      />
    );
  }

  // Coordinator only
  if (canCoordinate) {
    return <CoordinatorMedication showAdherenceSummary />;
  }

  // Caregiver only (or fallback when no elderly assigned yet)
  return (
    <CaregiverMedication
      key={`${user.userId}:${activeElderlyId ?? 'none'}`}
      caregiverId={user.userId}
    />
  );
}
