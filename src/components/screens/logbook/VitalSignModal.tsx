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
import { VITAL_SIGN_TYPES, type VitalSignTypeDef, type VitalSignTypeKey } from './types';

interface VitalSignModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
  }) => void;
}

export default function VitalSignModal({ visible, onClose, onSave }: VitalSignModalProps) {
  const insets = useSafeAreaInsets();
  const [selectedKey, setSelectedKey] = useState<VitalSignTypeKey>('BLOOD_PRESSURE');
  const [primaryVal, setPrimaryVal] = useState('');
  const [secondaryVal, setSecondaryVal] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  if (!visible) {
    return null;
  }

  const selectedType =
    VITAL_SIGN_TYPES.find((item) => item.key === selectedKey) ?? VITAL_SIGN_TYPES[0];

  const handleSelectType = (typeDef: VitalSignTypeDef) => {
    setSelectedKey(typeDef.key);
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
  };

  const isFormValid = selectedType.isDual
    ? primaryVal.trim().length > 0 && secondaryVal.trim().length > 0
    : primaryVal.trim().length > 0;

  const handleClose = () => {
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
    onClose();
  };

  const handleSubmit = () => {
    if (!isFormValid) {
      return;
    }

    const primaryNum = parseFloat(primaryVal.trim().replace(',', '.'));
    const secondaryNum = selectedType.isDual
      ? parseFloat(secondaryVal.trim().replace(',', '.'))
      : null;

    const valueDisplay = selectedType.isDual
      ? `${primaryVal.trim()}/${secondaryVal.trim()}`
      : primaryVal.trim();

    onSave({
      type: selectedType.key,
      label: selectedType.label,
      unit: selectedType.unit,
      valueDisplay,
      primaryValue: Number.isNaN(primaryNum) ? 0 : primaryNum,
      secondaryValue: secondaryNum !== null && !Number.isNaN(secondaryNum) ? secondaryNum : null,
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

        {/* Modal sheet card */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.sheet, { paddingBottom: Math.max(32, insets.bottom) }]}
        >
          {/* Sheet handle bar */}
          <View style={styles.handle} />

          {/* Title row */}
          <View style={styles.headerRow}>
            <Text style={[styles.title, { flex: 1, marginRight: 8 }]} numberOfLines={2}>
              Constante vital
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
            {/* Tipo de constante */}
            <Text style={styles.label}>Tipo de constante</Text>

            <Pressable style={styles.selectBox} onPress={() => setIsDropdownOpen((prev) => !prev)}>
              <Text style={styles.selectBoxText}>{selectedType.label}</Text>
              <ChevronDown size={16} color="#64748b" />
            </Pressable>

            {/* Dropdown list */}
            {isDropdownOpen && (
              <View style={styles.dropdownMenu}>
                {VITAL_SIGN_TYPES.map((typeDef) => {
                  const isSelected = typeDef.key === selectedType.key;
                  return (
                    <Pressable
                      key={typeDef.key}
                      style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                      onPress={() => handleSelectType(typeDef)}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          isSelected && styles.dropdownItemTextSelected,
                        ]}
                      >
                        {typeDef.label} ({typeDef.unit})
                      </Text>
                      {isSelected && <Check size={18} color={colors.primary} />}
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Dynamic Inputs */}
            {selectedType.isDual ? (
              <View style={styles.twoColumns}>
                <View style={styles.flexOne}>
                  <Text style={styles.label}>{selectedType.primaryLabel}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={selectedType.primaryPlaceholder}
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={primaryVal}
                    onChangeText={setPrimaryVal}
                  />
                </View>

                <View style={styles.flexOne}>
                  <Text style={styles.label}>{selectedType.secondaryLabel}</Text>
                  <TextInput
                    style={styles.input}
                    placeholder={selectedType.secondaryPlaceholder}
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    value={secondaryVal}
                    onChangeText={setSecondaryVal}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.marginTop8}>
                <Text style={styles.label}>{selectedType.primaryLabel}</Text>
                <TextInput
                  style={styles.input}
                  placeholder={selectedType.primaryPlaceholder}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  value={primaryVal}
                  onChangeText={setPrimaryVal}
                />
              </View>
            )}

            {/* Submit button */}
            <Pressable
              disabled={!isFormValid}
              accessibilityRole="button"
              accessibilityLabel="Guardar constante"
              style={[
                styles.submitButton,
                isFormValid ? styles.submitButtonEnabled : styles.submitButtonDisabled,
              ]}
              onPress={handleSubmit}
            >
              <Text
                style={[
                  styles.submitButtonText,
                  isFormValid ? styles.submitButtonTextEnabled : styles.submitButtonTextDisabled,
                ]}
              >
                Guardar constante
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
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
    marginBottom: 16,
  },
  title: {
    ...nativeUi.sheetTitle,
  },
  closeButton: {
    ...nativeUi.closeButton,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 8,
  },
  selectBoxText: {
    fontSize: 16,
    color: '#1e293b',
  },
  dropdownMenu: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    marginBottom: 16,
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
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemSelected: {
    backgroundColor: '#f0fdfa',
  },
  dropdownItemText: {
    fontSize: 15,
    color: '#1e293b',
  },
  dropdownItemTextSelected: {
    fontWeight: '700',
    color: colors.primary,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  flexOne: {
    flex: 1,
  },
  marginTop8: {
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1e293b',
  },
  submitButton: {
    ...nativeUi.submitButton,
    marginTop: 24,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 14,
  },
  submitButtonEnabled: {
    backgroundColor: colors.primary,
  },
  submitButtonDisabled: {
    backgroundColor: '#e2e8f0',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  submitButtonTextEnabled: {
    color: '#ffffff',
  },
  submitButtonTextDisabled: {
    color: '#94a3b8',
  },
});
