import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';
import { VITAL_SIGN_TYPES, type VitalSignTypeKey } from './types';

interface VitalSignFilterChipsProps {
  selectedTypes: VitalSignTypeKey[];
  onToggleType: (type: VitalSignTypeKey) => void;
  onSelectAll: () => void;
}

export default function VitalSignFilterChips({
  selectedTypes,
  onToggleType,
  onSelectAll,
}: VitalSignFilterChipsProps) {
  const isAllSelected = selectedTypes.length === 0;

  const tensionDef = VITAL_SIGN_TYPES.find((t) => t.key === 'BLOOD_PRESSURE');
  const satDef = VITAL_SIGN_TYPES.find((t) => t.key === 'OXYGEN_SATURATION');

  const pulseDef = VITAL_SIGN_TYPES.find((t) => t.key === 'HEART_RATE');
  const glucoseDef = VITAL_SIGN_TYPES.find((t) => t.key === 'GLUCOSE');
  const tempDef = VITAL_SIGN_TYPES.find((t) => t.key === 'TEMPERATURE');

  const renderChip = (key: VitalSignTypeKey, label: string) => {
    const isSelected = selectedTypes.includes(key);

    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={`Filtrar por ${label}`}
        onPress={() => onToggleType(key)}
        style={[styles.chip, isSelected ? styles.chipSelected : styles.chipUnselected]}
      >
        {isSelected && (
          <View style={styles.checkIcon}>
            <Check size={11} color="#ffffff" strokeWidth={3} />
          </View>
        )}
        <Text
          numberOfLines={1}
          style={[
            styles.chipText,
            isSelected ? styles.chipTextSelected : styles.chipTextUnselected,
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {/* Fila 1: Todas + Tensión arterial + Saturación O₂ */}
      <View style={styles.row}>
        {/* Chip "Todas" */}
        <View style={styles.flexTodas}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver todas las constantes"
            onPress={onSelectAll}
            style={[styles.chip, isAllSelected ? styles.chipSelected : styles.chipUnselected]}
          >
            {isAllSelected && (
              <View style={styles.checkIcon}>
                <Check size={11} color="#ffffff" strokeWidth={3} />
              </View>
            )}
            <Text
              numberOfLines={1}
              style={[
                styles.chipText,
                isAllSelected ? styles.chipTextSelected : styles.chipTextUnselected,
              ]}
            >
              Todas
            </Text>
          </Pressable>
        </View>

        {tensionDef && (
          <View style={styles.flexTension}>{renderChip(tensionDef.key, 'Tensión arterial')}</View>
        )}

        {satDef && (
          <View style={styles.flexSaturacion}>{renderChip(satDef.key, 'Saturación O₂')}</View>
        )}
      </View>

      {/* Fila 2: Pulso + Glucosa + Temperatura */}
      <View style={[styles.row, styles.secondRow]}>
        {pulseDef && (
          <View style={styles.flexEqual}>{renderChip(pulseDef.key, pulseDef.label)}</View>
        )}
        {glucoseDef && (
          <View style={styles.flexEqual}>{renderChip(glucoseDef.key, glucoseDef.label)}</View>
        )}
        {tempDef && <View style={styles.flexEqual}>{renderChip(tempDef.key, tempDef.label)}</View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondRow: {
    marginTop: 6,
  },
  flexTodas: {
    flex: 0.85,
  },
  flexTension: {
    flex: 1.4,
  },
  flexSaturacion: {
    flex: 1.25,
  },
  flexEqual: {
    flex: 1,
  },
  chip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 6,
    borderWidth: 1.5,
  },
  chipSelected: {
    backgroundColor: '#0f766e',
    borderColor: '#0f766e',
    elevation: 2,
    shadowColor: '#042f2e',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  chipUnselected: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    elevation: 1,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 1,
  },
  checkIcon: {
    marginRight: 4,
  },
  chipText: {
    fontSize: 11,
    textAlign: 'center',
  },
  chipTextSelected: {
    fontWeight: '700',
    color: '#ffffff',
  },
  chipTextUnselected: {
    fontWeight: '600',
    color: '#334155',
  },
});
