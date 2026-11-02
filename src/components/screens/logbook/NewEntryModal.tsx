import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nativeUi } from '@/constants/theme';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { View, Text, Pressable, TouchableWithoutFeedback, StyleSheet, Modal } from 'react-native';
import { X, ChevronRight, Activity, AlertTriangle, Mic } from 'lucide-react-native';

interface NewEntryModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectVitalSign: () => void;
  onSelectIncident: () => void;
  onSelectTurnover?: () => void;
}

export default function NewEntryModal({
  visible,
  onClose,
  onSelectVitalSign,
  onSelectIncident,
  onSelectTurnover,
}: NewEntryModalProps) {
  const insets = useSafeAreaInsets();
  if (!visible) {
    return null;
  }

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        ]}
      >
        {/* Backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        {/* Sheet content */}
        <View style={[styles.sheet, { paddingBottom: Math.max(32, insets.bottom) }]}>
          {/* Sheet handle bar */}
          <View style={styles.handle} />

          {/* Title row */}
          <View style={styles.headerRow}>
            <Text style={[styles.title, { flex: 1, marginRight: 8 }]} numberOfLines={2}>
              Nueva entrada
            </Text>
            <View className="shrink-0 flex-row items-center gap-1">
              <SyncStatusBadge variant="compact" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar modal"
                style={styles.closeButton}
                onPress={onClose}
              >
                <X size={18} color="#64748b" />
              </Pressable>
            </View>
          </View>

          {/* Option 1: Registrar constante vital */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Registrar constante vital"
            style={styles.optionVital}
            onPress={() => {
              onClose();
              onSelectVitalSign();
            }}
          >
            <View style={styles.iconContainerVital}>
              <Activity size={20} color="#0284c7" strokeWidth={2.4} />
            </View>
            <Text style={styles.optionText}>Registrar constante vital</Text>
            <ChevronRight size={20} color="#0284c7" />
          </Pressable>

          {/* Option 2: Reportar incidencia */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reportar incidencia"
            style={styles.optionIncident}
            onPress={() => {
              onClose();
              onSelectIncident();
            }}
          >
            <View style={styles.iconContainerIncident}>
              <AlertTriangle size={20} color="#f43f5e" />
            </View>
            <Text style={styles.optionText}>Reportar incidencia</Text>
            <ChevronRight size={20} color="#f43f5e" />
          </Pressable>

          {/* Option 3: Traspaso de turno */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Traspaso de turno (audio)"
            style={styles.optionTurnover}
            onPress={() => {
              onClose();
              onSelectTurnover?.();
            }}
          >
            <View style={styles.iconContainerTurnover}>
              <Mic size={20} color="#8b5cf6" />
            </View>
            <Text style={styles.optionText}>Traspaso de turno (audio)</Text>
            <ChevronRight size={20} color="#8b5cf6" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    zIndex: 998,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheet: {
    ...nativeUi.sheet,
    elevation: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  handle: {
    ...nativeUi.sheetHandle,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  title: {
    ...nativeUi.sheetTitle,
  },
  closeButton: {
    ...nativeUi.closeButton,
  },
  optionVital: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e0f2fe',
    backgroundColor: '#f0f9ff',
    padding: 16,
    marginBottom: 12,
  },
  iconContainerVital: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIncident: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ffe4e6',
    backgroundColor: '#fff1f2',
    padding: 16,
    marginBottom: 12,
  },
  iconContainerIncident: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffe4e6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTurnover: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f3e8ff',
    backgroundColor: '#faf5ff',
    padding: 16,
    marginBottom: 8,
  },
  iconContainerTurnover: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    marginLeft: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
  },
});
