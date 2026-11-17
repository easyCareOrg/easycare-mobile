import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { X, ChevronDown, Check } from 'lucide-react-native';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { colors, nativeUi } from '@/constants/theme';
import {
  EXTRACTION_TYPE_LABELS,
  parsePayload,
  type HandoverExtractionType,
  type IncidentPayload,
  type MedicationLogPayload,
  type TaskPayload,
  type VitalSignPayload,
} from '@/domain/handoverExtraction';
import { DOSE_STATUS_LABELS, type DoseOutcome } from '@/domain/emar';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  VITAL_SIGN_TYPES,
  type IncidentSeverityKey,
  type IncidentTypeKey,
  type VitalSignTypeKey,
} from './types';

type Props = {
  visible: boolean;
  type: HandoverExtractionType;
  payloadJson: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
};

const OUTCOMES: DoseOutcome[] = ['ADMINISTERED', 'OMITTED', 'REFUSED'];

export default function ExtractionEditModal({
  visible,
  type,
  payloadJson,
  onClose,
  onSave,
}: Props) {
  const basePayload = useMemo(
    () => parsePayload<Record<string, unknown>>(payloadJson),
    [payloadJson],
  );

  // TASK
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // INCIDENT
  const [incidentType, setIncidentType] = useState<IncidentTypeKey>('OTHER');
  const [severity, setSeverity] = useState<IncidentSeverityKey>('MEDIUM');
  const [description, setDescription] = useState('');
  const [requiresMedicalAttention, setRequiresMedicalAttention] = useState(false);
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);

  // MEDICATION
  const [medicationName, setMedicationName] = useState('');
  const [outcome, setOutcome] = useState<DoseOutcome>('ADMINISTERED');
  const [reason, setReason] = useState('');

  // VITAL
  const [vitalType, setVitalType] = useState<VitalSignTypeKey>('BLOOD_PRESSURE');
  const [valuePrimary, setValuePrimary] = useState('');
  const [valueSecondary, setValueSecondary] = useState('');
  const [unit, setUnit] = useState('');
  const [vitalDropdownOpen, setVitalDropdownOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;

    // Defer setState so it is not synchronous with the effect body
    // (react-hooks/set-state-in-effect + React Compiler).
    const timeoutId = setTimeout(() => {
      setTypeDropdownOpen(false);
      setVitalDropdownOpen(false);

      if (type === 'TASK') {
        const p = basePayload as TaskPayload;
        setTaskTitle(p.title ?? '');
        setTaskNotes(p.notes ?? '');
        return;
      }
      if (type === 'INCIDENT') {
        const p = basePayload as IncidentPayload;
        const t = INCIDENT_TYPES.find((x) => x.key === p.type)?.key ?? 'OTHER';
        const s = INCIDENT_SEVERITIES.find((x) => x.key === p.severity)?.key ?? 'MEDIUM';
        setIncidentType(t);
        setSeverity(s);
        setDescription(p.description ?? '');
        setRequiresMedicalAttention(Boolean(p.requiresMedicalAttention));
        return;
      }
      if (type === 'MEDICATION_LOG') {
        const p = basePayload as MedicationLogPayload;
        setMedicationName(p.medicationName ?? '');
        const nextOutcome = OUTCOMES.includes(p.outcome as DoseOutcome)
          ? (p.outcome as DoseOutcome)
          : 'ADMINISTERED';
        setOutcome(nextOutcome);
        setReason(p.reason ?? '');
        return;
      }
      if (type === 'VITAL_SIGN') {
        const p = basePayload as VitalSignPayload;
        const vt =
          VITAL_SIGN_TYPES.find((x) => x.key === p.vitalType)?.key ?? VITAL_SIGN_TYPES[0].key;
        const def = VITAL_SIGN_TYPES.find((x) => x.key === vt) ?? VITAL_SIGN_TYPES[0];
        setVitalType(vt);
        setValuePrimary(p.valuePrimary != null ? String(p.valuePrimary) : '');
        setValueSecondary(p.valueSecondary != null ? String(p.valueSecondary) : '');
        setUnit(p.unit || def.unit);
      }
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [visible, type, basePayload]);

  const selectedIncidentType =
    INCIDENT_TYPES.find((item) => item.key === incidentType) ?? INCIDENT_TYPES[0];
  const selectedVital =
    VITAL_SIGN_TYPES.find((item) => item.key === vitalType) ?? VITAL_SIGN_TYPES[0];

  const isFormValid = (() => {
    if (type === 'TASK') return Boolean(taskTitle.trim());
    if (type === 'INCIDENT') return description.trim().length > 0;
    if (type === 'MEDICATION_LOG') {
      if (outcome === 'ADMINISTERED') return true;
      return reason.trim().length > 0;
    }
    if (type === 'VITAL_SIGN') {
      if (!valuePrimary.trim()) return false;
      if (selectedVital.isDual && !valueSecondary.trim()) return false;
      return true;
    }
    return true;
  })();

  const handleSave = () => {
    if (!isFormValid) return;
    const next = { ...basePayload };

    if (type === 'TASK') {
      next.title = taskTitle.trim();
      next.notes = taskNotes.trim() || undefined;
    } else if (type === 'INCIDENT') {
      next.type = incidentType;
      next.severity = severity;
      next.description = description.trim();
      next.requiresMedicalAttention = requiresMedicalAttention;
    } else if (type === 'MEDICATION_LOG') {
      next.medicationName = medicationName.trim() || next.medicationName;
      next.outcome = outcome;
      next.reason = reason.trim() || undefined;
    } else if (type === 'VITAL_SIGN') {
      next.vitalType = vitalType;
      next.valuePrimary = Number(valuePrimary.trim().replace(',', '.'));
      next.valueSecondary = selectedVital.isDual
        ? Number(valueSecondary.trim().replace(',', '.'))
        : undefined;
      next.unit = unit.trim() || selectedVital.unit;
    }

    onSave(next);
    onClose();
  };

  const title = `Editar ${EXTRACTION_TYPE_LABELS[type] ?? 'borrador'}`;

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.45)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View style={styles.handle} />

      <View style={styles.headerRow}>
        <Text style={[styles.title, { flex: 1, marginRight: 8 }]} numberOfLines={2}>
          {title}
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

      <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
        {type === 'TASK' ? (
          <>
            <Text style={styles.sectionLabel}>Título</Text>
            <TextInput
              style={styles.input}
              value={taskTitle}
              onChangeText={setTaskTitle}
              placeholder="Título de la tarea"
              placeholderTextColor="#94a3b8"
            />
            <Text style={styles.sectionLabel}>Notas</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              value={taskNotes}
              onChangeText={setTaskNotes}
              multiline
              textAlignVertical="top"
              placeholder="Observaciones al completar..."
              placeholderTextColor="#94a3b8"
            />
          </>
        ) : null}

        {type === 'INCIDENT' ? (
          <>
            <Text style={styles.sectionLabel}>Nivel de gravedad</Text>
            <View style={styles.chipGrid}>
              {INCIDENT_SEVERITIES.map((item) => {
                const selected = item.key === severity;
                return (
                  <Pressable
                    key={item.key}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setSeverity(item.key)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>Tipo</Text>
            <Pressable
              style={styles.selectBox}
              onPress={() => setTypeDropdownOpen((prev) => !prev)}
            >
              <Text style={styles.selectBoxText}>{selectedIncidentType.label}</Text>
              <ChevronDown size={18} color="#64748b" />
            </Pressable>
            {typeDropdownOpen ? (
              <View style={styles.dropdownMenu}>
                {INCIDENT_TYPES.map((item) => {
                  const selected = item.key === incidentType;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.dropdownItem, selected && styles.dropdownItemSelected]}
                      onPress={() => {
                        setIncidentType(item.key);
                        setTypeDropdownOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          selected && styles.dropdownItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selected ? <Check size={16} color="#0f766e" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Text style={styles.sectionLabel}>Descripción *</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              placeholder="Describe lo ocurrido..."
              placeholderTextColor="#94a3b8"
            />

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: requiresMedicalAttention }}
              style={styles.checkboxRow}
              onPress={() => setRequiresMedicalAttention((prev) => !prev)}
            >
              <View style={[styles.checkbox, requiresMedicalAttention && styles.checkboxChecked]}>
                {requiresMedicalAttention ? (
                  <Check size={14} color="#ffffff" strokeWidth={3} />
                ) : null}
              </View>
              <Text style={styles.checkboxLabel}>Requiere atención médica</Text>
            </Pressable>
          </>
        ) : null}

        {type === 'MEDICATION_LOG' ? (
          <>
            <Text style={styles.sectionLabel}>Medicamento</Text>
            <TextInput
              style={styles.input}
              value={medicationName}
              onChangeText={setMedicationName}
              placeholder="Nombre"
              placeholderTextColor="#94a3b8"
            />
            <Text style={styles.sectionLabel}>Resultado</Text>
            <View style={styles.chipGrid}>
              {OUTCOMES.map((item) => {
                const selected = item === outcome;
                return (
                  <Pressable
                    key={item}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setOutcome(item)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {DOSE_STATUS_LABELS[item]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.sectionLabel}>Motivo{outcome === 'ADMINISTERED' ? '' : ' *'}</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              value={reason}
              onChangeText={setReason}
              multiline
              textAlignVertical="top"
              placeholder="Motivo u observación..."
              placeholderTextColor="#94a3b8"
            />
          </>
        ) : null}

        {type === 'VITAL_SIGN' ? (
          <>
            <Text style={styles.sectionLabel}>Tipo</Text>
            <Pressable
              style={styles.selectBox}
              onPress={() => setVitalDropdownOpen((prev) => !prev)}
            >
              <Text style={styles.selectBoxText}>{selectedVital.label}</Text>
              <ChevronDown size={18} color="#64748b" />
            </Pressable>
            {vitalDropdownOpen ? (
              <View style={styles.dropdownMenu}>
                {VITAL_SIGN_TYPES.map((item) => {
                  const selected = item.key === vitalType;
                  return (
                    <Pressable
                      key={item.key}
                      style={[styles.dropdownItem, selected && styles.dropdownItemSelected]}
                      onPress={() => {
                        setVitalType(item.key);
                        setUnit(item.unit);
                        setVitalDropdownOpen(false);
                        if (!item.isDual) setValueSecondary('');
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownItemText,
                          selected && styles.dropdownItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selected ? <Check size={16} color="#0f766e" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Text style={styles.sectionLabel}>{selectedVital.primaryLabel} *</Text>
            <TextInput
              style={styles.input}
              value={valuePrimary}
              onChangeText={setValuePrimary}
              keyboardType="decimal-pad"
              placeholder={selectedVital.primaryPlaceholder}
              placeholderTextColor="#94a3b8"
            />
            {selectedVital.isDual ? (
              <>
                <Text style={styles.sectionLabel}>{selectedVital.secondaryLabel} *</Text>
                <TextInput
                  style={styles.input}
                  value={valueSecondary}
                  onChangeText={setValueSecondary}
                  keyboardType="decimal-pad"
                  placeholder={selectedVital.secondaryPlaceholder}
                  placeholderTextColor="#94a3b8"
                />
              </>
            ) : null}
            <Text style={styles.sectionLabel}>Unidad</Text>
            <TextInput
              style={styles.input}
              value={unit}
              onChangeText={setUnit}
              placeholder={selectedVital.unit}
              placeholderTextColor="#94a3b8"
            />
          </>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={!isFormValid}
          style={[
            styles.submitButton,
            isFormValid ? styles.submitButtonActive : styles.submitButtonDisabled,
          ]}
          onPress={handleSave}
        >
          <Text
            style={[
              styles.submitButtonText,
              isFormValid ? styles.submitButtonTextActive : styles.submitButtonTextDisabled,
            ]}
          >
            Guardar cambios
          </Text>
        </Pressable>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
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
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: '#1e293b',
    marginBottom: 12,
  },
  textarea: {
    minHeight: 96,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipSelected: {
    borderColor: '#0f766e',
    backgroundColor: '#f0fdfa',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextSelected: {
    color: '#0f766e',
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
    marginBottom: 12,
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
    marginBottom: 12,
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
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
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
    marginTop: 8,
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
