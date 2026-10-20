import { Modal, View, Text, Pressable, TouchableWithoutFeedback } from 'react-native';
import { X, ChevronRight, Activity, AlertTriangle, Mic } from 'lucide-react-native';

interface NewEntryModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectVitalSign: () => void;
  onSelectIncident?: () => void;
  onSelectTurnover?: () => void;
}

export default function NewEntryModal({
  visible,
  onClose,
  onSelectVitalSign,
  onSelectIncident,
  onSelectTurnover,
}: NewEntryModalProps) {
  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View className="flex-1 justify-end bg-black/40">
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <View className="rounded-t-3xl bg-white px-5 pb-8 pt-3 shadow-2xl">
              {/* Sheet handle bar */}
              <View className="mb-4 h-1 w-12 self-center rounded-full bg-slate-300" />

              {/* Title row */}
              <View className="mb-5 flex-row items-center justify-between">
                <Text className="text-xl font-bold text-slate-900">Nueva entrada</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar modal"
                  className="rounded-xl bg-slate-100 p-2 active:bg-slate-200"
                  onPress={onClose}
                >
                  <X size={18} color="#64748b" />
                </Pressable>
              </View>

              {/* Option 1: Registrar constante vital */}
              <Pressable
                className="mb-3 flex-row items-center rounded-2xl border border-sky-100 bg-sky-50 p-4 active:bg-sky-100"
                onPress={() => {
                  onClose();
                  onSelectVitalSign();
                }}
              >
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-sky-100">
                  <Activity size={20} color="#0284c7" strokeWidth={2.4} />
                </View>
                <Text className="ml-3 flex-1 text-base font-semibold text-slate-800">
                  Registrar constante vital
                </Text>
                <ChevronRight size={20} color="#0284c7" />
              </Pressable>

              {/* Option 2: Reportar incidencia */}
              <Pressable
                className="mb-3 flex-row items-center rounded-2xl border border-rose-100 bg-rose-50 p-4 active:bg-rose-100"
                onPress={() => {
                  onClose();
                  onSelectIncident?.();
                }}
              >
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-rose-100">
                  <AlertTriangle size={20} color="#f43f5e" />
                </View>
                <Text className="ml-3 flex-1 text-base font-semibold text-slate-800">
                  Reportar incidencia
                </Text>
                <ChevronRight size={20} color="#f43f5e" />
              </Pressable>

              {/* Option 3: Traspaso de turno */}
              <Pressable
                className="mb-2 flex-row items-center rounded-2xl border border-purple-100 bg-purple-50 p-4 active:bg-purple-100"
                onPress={() => {
                  onClose();
                  onSelectTurnover?.();
                }}
              >
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-purple-100">
                  <Mic size={20} color="#8b5cf6" />
                </View>
                <Text className="ml-3 flex-1 text-base font-semibold text-slate-800">
                  Traspaso de turno (audio)
                </Text>
                <ChevronRight size={20} color="#8b5cf6" />
              </Pressable>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
