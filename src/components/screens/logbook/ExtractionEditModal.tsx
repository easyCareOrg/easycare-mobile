import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, ChevronDown, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Input } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { DOSE_STATUS_LABELS, type DoseOutcome } from '@/domain/emar';
import {
  getExtractionTypeLabel,
  parsePayload,
  type HandoverExtractionType,
  type IncidentPayload,
  type MedicationLogPayload,
  type TaskPayload,
  type VitalSignPayload,
} from '@/domain/handoverExtraction';
import { formatVitalUnit } from '@/domain/logbook';
import { iconStrokes, useRoleTheme } from '@/theme';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  SEVERITY_SELECTED_STYLES,
  VITAL_SIGN_TYPES,
  type IncidentSeverityKey,
  type IncidentTypeKey,
  type PredefinedVitalSignTypeKey,
} from './types';

type Props = {
  visible: boolean;
  type: HandoverExtractionType;
  payloadJson: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
};

const OUTCOMES: DoseOutcome[] = ['ADMINISTERED', 'OMITTED', 'REFUSED'];

function isFiniteDecimalInput(raw: string): boolean {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) {
    return false;
  }
  return Number.isFinite(Number(normalized));
}

export default function ExtractionEditModal({
  visible,
  type,
  payloadJson,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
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
  const [vitalType, setVitalType] = useState<PredefinedVitalSignTypeKey>('BLOOD_PRESSURE');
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
        const typeKey = INCIDENT_TYPES.find((x) => x.key === p.type)?.key ?? 'OTHER';
        const s = INCIDENT_SEVERITIES.find((x) => x.key === p.severity)?.key ?? 'MEDIUM';
        setIncidentType(typeKey);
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
      if (!isFiniteDecimalInput(valuePrimary)) return false;
      if (selectedVital.isDual && !isFiniteDecimalInput(valueSecondary)) return false;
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

  const title = t('extraction.edit.title', {
    type: getExtractionTypeLabel(type) ?? t('extraction.edit.draftFallback'),
  });
  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.45)';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropColor={backdropColor}
      sheetStyle={{
        backgroundColor: theme.neutral.surface,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingTop: 12,
      }}
    >
      <View className="mb-4 h-[6px] w-[44px] self-center rounded-full bg-check-border/35" />

      <View className="mb-4 flex-row items-center justify-between gap-2">
        <AppText variant="subtitle" tone="brandDark" className="flex-1" numberOfLines={2}>
          {title}
        </AppText>
        <View className="shrink-0 flex-row items-center gap-1.5">
          <SyncStatusBadge variant="compact" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:a11y.closeModal')}
            onPress={onClose}
            className="h-8 w-8 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          >
            <X size={16} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
        <View className="gap-4 pb-2">
          {type === 'TASK' ? (
            <>
              <Input
                label={t('extraction.edit.taskTitleLabel')}
                value={taskTitle}
                onChangeText={setTaskTitle}
                placeholder={t('extraction.edit.taskTitlePlaceholder')}
              />
              <Input
                label={t('extraction.edit.notesLabel')}
                value={taskNotes}
                onChangeText={setTaskNotes}
                multiline
                placeholder={t('extraction.edit.notesPlaceholder')}
              />
            </>
          ) : null}

          {type === 'INCIDENT' ? (
            <>
              <View className="gap-2">
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('incidentForm.severityLabel')}
                </Text>
                <View className="flex-row flex-wrap justify-between gap-y-2.5">
                  {INCIDENT_SEVERITIES.map((item) => {
                    const isSelected = item.key === severity;
                    const activeStyle = SEVERITY_SELECTED_STYLES[item.key];
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityLabel={t('incidentForm.severityA11y', { label: item.label })}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSeverity(item.key)}
                        style={
                          isSelected
                            ? {
                                width: '48.5%',
                                borderColor: activeStyle.borderColor,
                                backgroundColor: activeStyle.backgroundColor,
                                borderWidth: 1.5,
                              }
                            : {
                                width: '48.5%',
                                borderColor: theme.neutral.border,
                                backgroundColor: theme.neutral.cardGray,
                                borderWidth: 1,
                              }
                        }
                        className="min-h-[44px] items-center justify-center rounded-compact px-3 py-2.5 active:opacity-80"
                      >
                        <Text
                          style={isSelected ? { color: activeStyle.textColor } : undefined}
                          className={[
                            'text-[14px]',
                            isSelected ? 'font-sans-semibold' : 'font-sans-medium text-ink-muted',
                          ].join(' ')}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View className="gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('incidentForm.typeLabel')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('incidentForm.selectTypeA11y')}
                  onPress={() => setTypeDropdownOpen((prev) => !prev)}
                  className="min-h-[46px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 active:bg-brand-soft/40"
                >
                  <Text className="flex-1 font-sans-medium text-[15px] text-ink">
                    {selectedIncidentType.label}
                  </Text>
                  <ChevronDown
                    size={18}
                    color={theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
                {typeDropdownOpen ? (
                  <View className="overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
                    {INCIDENT_TYPES.map((item, index) => {
                      const selected = item.key === incidentType;
                      return (
                        <Pressable
                          key={item.key}
                          onPress={() => {
                            setIncidentType(item.key);
                            setTypeDropdownOpen(false);
                          }}
                          className={[
                            'flex-row items-center justify-between px-4 py-3 active:opacity-75',
                            index > 0 ? 'border-t border-brand-border/40' : '',
                            selected ? 'bg-brand-soft' : 'bg-surface',
                          ].join(' ')}
                        >
                          <Text
                            className={[
                              'flex-1 text-[14px]',
                              selected
                                ? 'font-sans-semibold text-brand-dark'
                                : 'font-sans text-ink',
                            ].join(' ')}
                          >
                            {item.label}
                          </Text>
                          {selected ? (
                            <Check
                              size={16}
                              color={theme.brand.dark}
                              strokeWidth={iconStrokes.active}
                            />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              <Input
                label={t('incidentForm.descriptionLabel')}
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder={t('extraction.edit.descriptionPlaceholder')}
              />

              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: requiresMedicalAttention }}
                accessibilityLabel={t('incidentForm.requiresMedicalAttention')}
                onPress={() => setRequiresMedicalAttention((prev) => !prev)}
                className="flex-row items-center gap-3 py-1 active:opacity-80"
              >
                <View
                  style={
                    requiresMedicalAttention
                      ? {
                          borderColor: theme.brand.dark,
                          backgroundColor: theme.brand.dark,
                        }
                      : {
                          borderColor: theme.neutral.checkBorder,
                          backgroundColor: theme.neutral.surface,
                        }
                  }
                  className="h-[22px] w-[22px] items-center justify-center rounded-[6px] border-[1.5px]"
                >
                  {requiresMedicalAttention ? (
                    <Check size={14} color={theme.brand.onPrimary} strokeWidth={3} />
                  ) : null}
                </View>
                <Text className="flex-1 font-sans-medium text-[14px] text-ink">
                  {t('incidentForm.requiresMedicalAttention')}
                </Text>
              </Pressable>
            </>
          ) : null}

          {type === 'MEDICATION_LOG' ? (
            <>
              <Input
                label={t('extraction.edit.medicationLabel')}
                value={medicationName}
                onChangeText={setMedicationName}
                placeholder={t('extraction.edit.medicationPlaceholder')}
              />

              <View className="gap-2">
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('extraction.edit.outcomeLabel')}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {OUTCOMES.map((item) => {
                    const selected = item === outcome;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityLabel={t('extraction.edit.outcomeA11y', {
                          label: DOSE_STATUS_LABELS[item],
                        })}
                        accessibilityState={{ selected }}
                        onPress={() => setOutcome(item)}
                        className={[
                          'min-h-[40px] items-center justify-center rounded-pill px-4 py-2 active:opacity-80',
                          selected
                            ? 'border-[1.5px] border-brand-dark bg-brand-soft'
                            : 'border border-brand-border/60 bg-card-gray',
                        ].join(' ')}
                      >
                        <Text
                          className={[
                            'text-[13px]',
                            selected
                              ? 'font-sans-semibold text-brand-dark'
                              : 'font-sans-medium text-ink-muted',
                          ].join(' ')}
                        >
                          {DOSE_STATUS_LABELS[item]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Input
                label={
                  outcome === 'ADMINISTERED'
                    ? t('extraction.edit.reasonLabel')
                    : t('extraction.edit.reasonLabelRequired')
                }
                value={reason}
                onChangeText={setReason}
                multiline
                placeholder={t('extraction.edit.reasonPlaceholder')}
              />
            </>
          ) : null}

          {type === 'VITAL_SIGN' ? (
            <>
              <View className="gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink">
                  {t('vitalForm.typeLabel')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('vitalForm.selectTypeA11y')}
                  onPress={() => setVitalDropdownOpen((prev) => !prev)}
                  className="min-h-[46px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 active:bg-brand-soft/40"
                >
                  <Text className="flex-1 font-sans-medium text-[15px] text-ink">
                    {selectedVital.label}
                  </Text>
                  <ChevronDown
                    size={18}
                    color={theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
                {vitalDropdownOpen ? (
                  <View className="overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
                    {VITAL_SIGN_TYPES.map((item, index) => {
                      const selected = item.key === vitalType;
                      return (
                        <Pressable
                          key={item.key}
                          onPress={() => {
                            setVitalType(item.key);
                            setUnit(item.unit);
                            setVitalDropdownOpen(false);
                            if (!item.isDual) setValueSecondary('');
                          }}
                          className={[
                            'flex-row items-center justify-between px-4 py-3 active:opacity-75',
                            index > 0 ? 'border-t border-brand-border/40' : '',
                            selected ? 'bg-brand-soft' : 'bg-surface',
                          ].join(' ')}
                        >
                          <Text
                            className={[
                              'flex-1 text-[14px]',
                              selected
                                ? 'font-sans-semibold text-brand-dark'
                                : 'font-sans text-ink',
                            ].join(' ')}
                          >
                            {item.label} ({formatVitalUnit(item.unit)})
                          </Text>
                          {selected ? (
                            <Check
                              size={16}
                              color={theme.brand.dark}
                              strokeWidth={iconStrokes.active}
                            />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              {selectedVital.isDual ? (
                <View className="flex-row gap-3">
                  <Input
                    containerClassName="flex-1"
                    label={t('extraction.edit.requiredField', {
                      label: selectedVital.primaryLabel,
                    })}
                    value={valuePrimary}
                    onChangeText={setValuePrimary}
                    keyboardType="decimal-pad"
                    placeholder={selectedVital.primaryPlaceholder}
                  />
                  <Input
                    containerClassName="flex-1"
                    label={t('extraction.edit.requiredField', {
                      label: selectedVital.secondaryLabel,
                    })}
                    value={valueSecondary}
                    onChangeText={setValueSecondary}
                    keyboardType="decimal-pad"
                    placeholder={selectedVital.secondaryPlaceholder}
                  />
                </View>
              ) : (
                <Input
                  label={t('extraction.edit.requiredField', { label: selectedVital.primaryLabel })}
                  value={valuePrimary}
                  onChangeText={setValuePrimary}
                  keyboardType="decimal-pad"
                  placeholder={selectedVital.primaryPlaceholder}
                />
              )}

              <Input
                label={t('extraction.edit.unitLabel')}
                value={unit}
                onChangeText={setUnit}
                placeholder={formatVitalUnit(selectedVital.unit)}
              />
            </>
          ) : null}

          <Button
            label={t('extraction.edit.save')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!isFormValid}
            onPress={handleSave}
            className="mt-1"
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
