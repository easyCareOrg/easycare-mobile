import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import FamilyCoordinatorHome from '@/components/screens/home/FamilyCoordinatorHome';
import CaregiverHome from '@/components/screens/home/CaregiverHome';

export default function HomeScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <FamilyCoordinatorHome />;
  }

  if (user?.role === 'CAREGIVER') {
    return <CaregiverHome />;
  }

  // Fallback if role is not recognized or loading
  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando inicio...</Text>
    </View>
  );
}
