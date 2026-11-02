import { View, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import CaregiverMedication from '@/components/screens/medication/CaregiverMedication';
import CoordinatorMedication from '@/components/screens/medication/CoordinatorMedication';

export default function MedicationScreen() {
  const { user } = useAuth();
  const { elderlyId } = useLocalSearchParams<{ elderlyId?: string }>();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <CoordinatorMedication userId={user.userId} />;
  }

  if (user?.role === 'CAREGIVER') {
    return (
      <CaregiverMedication
        key={`${user.userId}:${elderlyId ?? ''}`}
        caregiverId={user.userId}
        initialElderlyId={elderlyId}
      />
    );
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando medicación...</Text>
    </View>
  );
}
