import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import CoordinatorMedication from '@/components/screens/medication/CoordinatorMedication';

export default function MedicationScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <CoordinatorMedication userId={user.userId} />;
  }

  if (user?.role === 'CAREGIVER') {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <Text className="text-xl font-bold">Medicación - Cuidador</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando medicación...</Text>
    </View>
  );
}
