import { useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { CheckCircle2, X } from 'lucide-react-native';

interface SuccessToastProps {
  message: string;
  visible: boolean;
  onDismiss: () => void;
  durationMs?: number;
}

export default function SuccessToast({
  message,
  visible,
  onDismiss,
  durationMs = 4000,
}: SuccessToastProps) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);

    return () => clearTimeout(timer);
  }, [visible, onDismiss, durationMs]);

  if (!visible) return null;

  return (
    <View className="absolute top-2 left-4 right-4 z-50 flex-row items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-md shadow-emerald-200">
      <View className="flex-1 flex-row items-center mr-2">
        <View className="mr-3 h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 size={18} color="#059669" />
        </View>
        <Text className="flex-1 text-sm font-semibold text-emerald-900">{message}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar notificación"
        className="rounded-lg p-1 active:bg-emerald-100"
        onPress={onDismiss}
      >
        <X size={16} color="#059669" />
      </Pressable>
    </View>
  );
}
