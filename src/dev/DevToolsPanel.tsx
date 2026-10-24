/**
 * TEMPORARY panel (development builds only). See `src/dev/devData.ts` for how to remove it.
 */
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { clearRoutinesAndTasks, seedElderly } from './devData';

export function DevToolsPanel() {
  const { user } = useAuth();
  const [message, setMessage] = useState<string | null>(null);

  if (!__DEV__ || !user) {
    return null;
  }

  function run(action: () => Promise<string>) {
    action().then(setMessage, (error: unknown) =>
      setMessage(error instanceof Error ? error.message : 'Error'),
    );
  }

  function confirmClear() {
    Alert.alert(
      'Borrar rutinas y tareas',
      'Borra de forma permanente TODAS las rutinas y tareas diarias de este dispositivo. No toca usuarios, personas mayores ni asignaciones.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => run(clearRoutinesAndTasks) },
      ],
    );
  }

  return (
    <View className="gap-2 border-b border-dashed border-slate-300 bg-slate-100 px-4 py-3">
      <Text className="text-xs font-bold uppercase text-slate-500">
        Herramientas temporales (dev)
      </Text>
      <View className="flex-row gap-2">
        <Pressable
          className="flex-1 items-center rounded-lg border border-slate-300 bg-white py-2"
          onPress={() => run(() => seedElderly(user))}
        >
          <Text className="text-sm font-bold text-slate-700">Sembrar persona mayor</Text>
        </Pressable>
        <Pressable
          className="flex-1 items-center rounded-lg border border-red-300 bg-white py-2"
          onPress={confirmClear}
        >
          <Text className="text-sm font-bold text-red-600">Borrar rutinas y tareas</Text>
        </Pressable>
      </View>
      {message ? <Text className="text-xs text-slate-600">{message}</Text> : null}
    </View>
  );
}
