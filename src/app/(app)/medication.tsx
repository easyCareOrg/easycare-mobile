import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import CaregiverMedication from '@/components/screens/medication/CaregiverMedication';
import CoordinatorMedication from '@/components/screens/medication/CoordinatorMedication';

export default function MedicationScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <CoordinatorMedication userId={user.userId} />;
  }

  if (user?.role === 'CAREGIVER') {
    return <CaregiverMedication caregiverId={user.userId} />;
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando medicación...</Text>
    </View>
  );
}
