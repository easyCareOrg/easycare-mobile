import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, nativeUi } from '@/constants/theme';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Modal,
} from 'react-native';
import { X, ChevronDown, Check } from 'lucide-react-native';
import {
  INCIDENT_TYPES,
  INCIDENT_SEVERITIES,
  type IncidentSeverityKey,
  type IncidentTypeKey,
} from './types';

interface IncidentModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (payload: {
    type: IncidentTypeKey;
    severity: IncidentSeverityKey;
    description: string;
    requiresMedicalAttention: boolean;
  }) => void;
}

export default function IncidentModal({ visible, onClose, onSave }: IncidentModalProps) {
  const insets = useSafeAreaInsets();
  const [severity, setSeverity] = useState<IncidentSeverityKey>('LOW');
  const [type, setType] = useState<IncidentTypeKey>('FALL');
  const [description, setDescription] = useState('');
  const [requiresMedicalAttention, setRequiresMedicalAttention] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  if (!visible) {
    return null;
  }

  const selectedTypeDef = INCIDENT_TYPES.find((item) => item.key === type) ?? INCIDENT_TYPES[0];

  const isFormValid = description.trim().length > 0;

  const handleClose = () => {
    setIsDropdownOpen(false);
    setDescription('');
    setSeverity('LOW');
    setType('FALL');
    setRequiresMedicalAttention(false);
    onClose();
  };

  const handleSubmit = () => {
    if (!isFormValid) {
      return;
    }

    onSave({
      type,
      severity,
      description: description.trim(),
      requiresMedicalAttention,
    });

    handleClose();
  };

  return (
    <Modal transparent visible animationType="slide" onRequestClose={handleClose}>
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
        ]}
      >
        {/* Backdrop */}
        <TouchableWithoutFeedback onPress={handleClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        {/* Modal sheet */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.sheet, { paddingBottom: Math.max(32, insets.bottom) }]}
        >
          {/* Handle bar */}
          <View style={styles.handle} />

          {/* Title row */}
          <View style={styles.headerRow}>
            <Text style={[styles.title, { flex: 1, marginRight: 8 }]} numberOfLines={2}>
              Reportar incidencia
            </Text>
            <View className="shrink-0 flex-row items-center gap-1">
              <SyncStatusBadge variant="compact" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar modal"
                style={styles.closeButton}
                onPress={handleClose}
              >
                <X size={18} color="#64748b" />
              </Pressable>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
            {/* Nivel de gravedad */}
            <Text style={styles.sectionLabel}>Nivel de gravedad</Text>
            <View style={styles.severityGrid}>
              {INCIDENT_SEVERITIES.map((item) => {
                const isSelected = item.key === severity;

                // Styles per severity level
                let activeBorderColor = '#22c55e';
                let activeBgColor = '#f0fdf4';
                let activeTextColor = '#15803d';

                if (item.key === 'MEDIUM') {
                  activeBorderColor = '#f59e0b';
                  activeBgColor = '#fffbeb';
                  activeTextColor = '#b45309';
                } else if (item.key === 'HIGH') {
                  activeBorderColor = '#f97316';
                  activeBgColor = '#fff7ed';
                  activeTextColor = '#c2410c';
                } else if (item.key === 'CRITICAL') {
                  activeBorderColor = '#ef4444';
                  activeBgColor = '#fef2f2';
                  activeTextColor = '#b91c1c';
                }

                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Gravedad ${item.label}`}
                    style={[
                      styles.severityButton,
                      isSelected
                        ? {
                            borderColor: activeBorderColor,
                            backgroundColor: activeBgColor,
                            borderWidth: 1.5,
                          }
                        : styles.severityButtonUnselected,
                    ]}
                    onPress={() => setSeverity(item.key)}
                  >
                    <Text
                      style={[
                        styles.severityButtonText,
                        isSelected
                          ? { color: activeTextColor, fontWeight: '700' }
                          : styles.severityTextUnselected,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Tipo de incidencia */}
            <Text style={styles.sectionLabel}>Tipo de incidencia</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Seleccionar tipo de incidencia"
              style={styles.selectBox}
              onPress={() => setIsDropdownOpen((prev) => !prev)}
            >
              <Text style={styles.selectBoxText}>{selectedTypeDef.label}</Text>
              <ChevronDown size={18} color="#64748b" />
            </Pressable>

            {/* Dropdown menu */}
            {isDropdownOpen && (
              <View style={styles.dropdownMenu}>
                {INCIDENT_TYPES.map((typeDef) => {
                  const isSelected = typeDef.key === type;
                  return (
                    <Pressable
                      key={typeDef.key}
                      style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                      onPress={() => {
                        setType(typeDef.key);
                        setIsDropdownOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          isSelected && styles.dropdownItemTextSelected,
                        ]}
                      >
                        {typeDef.label}
                      </Text>
                      {isSelected && <Check size={16} color="#0f766e" />}
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Descripción * */}
            <Text style={styles.sectionLabel}>Descripción *</Text>
            <View style={styles.textareaWrapper}>
              <TextInput
                style={styles.textarea}
                placeholder="Describe lo ocurrido con detalle..."
                placeholderTextColor="#94a3b8"
                multiline
                numberOfLines={4}
                value={description}
                onChangeText={setDescription}
                textAlignVertical="top"
              />
              {/* Subtle resize grip decor */}
              <View style={styles.textareaGrip}>
                <View style={[styles.gripLine, { width: 8 }]} />
                <View style={[styles.gripLine, { width: 4 }]} />
              </View>
            </View>

            {/* Requiere atención médica */}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: requiresMedicalAttention }}
              accessibilityLabel="Requiere atención médica"
              style={styles.checkboxRow}
              onPress={() => setRequiresMedicalAttention((prev) => !prev)}
            >
              <View style={[styles.checkbox, requiresMedicalAttention && styles.checkboxChecked]}>
                {requiresMedicalAttention && <Check size={14} color="#ffffff" strokeWidth={3} />}
              </View>
              <Text style={styles.checkboxLabel}>Requiere atención médica</Text>
            </Pressable>

            {/* Botón registrar */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Registrar incidencia"
              disabled={!isFormValid}
              style={[
                styles.submitButton,
                isFormValid ? styles.submitButtonActive : styles.submitButtonDisabled,
              ]}
              onPress={handleSubmit}
            >
              <Text
                style={[
                  styles.submitButtonText,
                  isFormValid ? styles.submitButtonTextActive : styles.submitButtonTextDisabled,
                ]}
              >
                Registrar incidencia
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    zIndex: 999,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheet: {
    ...nativeUi.sheet,
    maxHeight: '92%',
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
    marginBottom: 18,
  },
  title: {
    ...nativeUi.sheetTitle,
  },
  closeButton: {
    ...nativeUi.closeButton,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
    marginTop: 4,
  },
  severityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  severityButton: {
    width: '48.5%',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  severityButtonUnselected: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  severityButtonText: {
    fontSize: 15,
  },
  severityTextUnselected: {
    color: '#475569',
    fontWeight: '600',
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 14,
  },
  selectBoxText: {
    fontSize: 15,
    color: '#1e293b',
    fontWeight: '500',
  },
  dropdownMenu: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    marginTop: -6,
    marginBottom: 14,
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemSelected: {
    backgroundColor: '#f0fdfa',
  },
  dropdownItemText: {
    fontSize: 15,
    color: '#334155',
  },
  dropdownItemTextSelected: {
    color: '#0f766e',
    fontWeight: '600',
  },
  textareaWrapper: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    position: 'relative',
    marginBottom: 4,
  },
  textarea: {
    minHeight: 110,
    maxHeight: 150,
    padding: 12,
    fontSize: 15,
    color: '#1e293b',
  },
  textareaGrip: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    alignItems: 'flex-end',
  },
  gripLine: {
    height: 1.5,
    backgroundColor: '#cbd5e1',
    marginVertical: 1.5,
    borderRadius: 1,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 20,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: {
    borderColor: '#0f766e',
    backgroundColor: colors.primary,
  },
  checkboxLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: '#334155',
  },
  submitButton: {
    ...nativeUi.submitButton,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  submitButtonActive: {
    backgroundColor: colors.primary,
  },
  submitButtonDisabled: {
    backgroundColor: '#e2e8f0',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  submitButtonTextActive: {
    color: '#ffffff',
  },
  submitButtonTextDisabled: {
    color: '#64748b',
  },
});
