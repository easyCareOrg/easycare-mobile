import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import CaregiverTasksScreen from '@/components/screens/Tasks/CaregiverTasksScreen';
import FamilyTasksScreen from '@/components/screens/Tasks/FamilyTasksScreen';

export default function ActividadesScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <FamilyTasksScreen />;
  }

  if (user?.role === 'CAREGIVER') {
    return <CaregiverTasksScreen />;
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando actividades...</Text>
    </View>
  );
}
