import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import CaregiverTasksPage from '@/pages/CaregiverTasksPage';
import TasksPage from '@/pages/TasksPage';

export default function ActividadesScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return <TasksPage />;
  }

  if (user?.role === 'CAREGIVER') {
    return <CaregiverTasksPage />;
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando actividades...</Text>
    </View>
  );
}
