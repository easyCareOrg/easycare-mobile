import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, Check, ChevronDown, Plus, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Badge, Button, Input } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { DraftAttachment } from '@/domain/attachments';
import {
  CUSTOM_VITAL_NAME_MAX,
  CUSTOM_VITAL_UNIT_MAX,
  cleanCustomVitalText,
  formatCustomVitalSelectorLabel,
  parseVitalNumberInput,
  type CustomVitalValidationErrorCode,
} from '@/domain/customVitals';
import { formatVitalUnit, getVitalSignDisplayLabel } from '@/domain/logbook';
import { cleanupTempAttachmentUri } from '@/services/logbookAttachmentPrepare';
import { iconStrokes, useRoleTheme } from '@/theme';
import AttachmentPickerSection from './AttachmentPickerSection';
import {
  VITAL_SIGN_TYPES,
  type CustomVitalTypeOption,
  type PredefinedVitalSignTypeKey,
  type VitalSignTypeKey,
} from './types';

export type CreateCustomVitalActionResult =
  | { ok: true; item: CustomVitalTypeOption }
  | { ok: false; field: 'name' | 'unit'; code: CustomVitalValidationErrorCode }
  | { ok: false; message: string };

interface VitalSignModalProps {
  visible: boolean;
  onClose: () => void;
  customVitalTypes?: readonly CustomVitalTypeOption[];
  onCreateCustomVitalType?: (input: {
    name: string;
    unit: string;
  }) => Promise<CreateCustomVitalActionResult>;
  onSave: (payload: {
    type: VitalSignTypeKey;
    label: string;
    unit: string;
    valueDisplay: string;
    primaryValue: number;
    secondaryValue: number | null;
    customVitalTypeId?: string | null;
    customName?: string | null;
    attachments?: DraftAttachment[];
  }) => void;
}

type SelectedVitalChoice =
  { kind: 'predefined'; key: PredefinedVitalSignTypeKey } | { kind: 'custom'; id: string };

type ModalMode = 'record' | 'create_custom';

export default function VitalSignModal({
  visible,
  onClose,
  customVitalTypes = [],
  onCreateCustomVitalType,
  onSave,
}: VitalSignModalProps) {
  const { t } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
  const [mode, setMode] = useState<ModalMode>('record');
  const [selectedChoice, setSelectedChoice] = useState<SelectedVitalChoice>({
    kind: 'predefined',
    key: 'BLOOD_PRESSURE',
  });
  const [createdFallback, setCreatedFallback] = useState<CustomVitalTypeOption | null>(null);

  // Value recording fields
  const [primaryVal, setPrimaryVal] = useState('');
  const [secondaryVal, setSecondaryVal] = useState('');
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Create custom constant fields
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('');
  const [customNameError, setCustomNameError] = useState<string | null>(null);
  const [customUnitError, setCustomUnitError] = useState<string | null>(null);
  const [customFormError, setCustomFormError] = useState<string | null>(null);
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);

  const availableCustomVitals = useMemo(() => {
    if (!createdFallback || customVitalTypes.some((item) => item.id === createdFallback.id)) {
      return customVitalTypes;
    }
    return [...customVitalTypes, createdFallback].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );
  }, [customVitalTypes, createdFallback]);

  const selectedPredefined =
    selectedChoice.kind === 'predefined'
      ? (VITAL_SIGN_TYPES.find((item) => item.key === selectedChoice.key) ?? VITAL_SIGN_TYPES[0])
      : null;

  const selectedCustom =
    selectedChoice.kind === 'custom'
      ? (availableCustomVitals.find((item) => item.id === selectedChoice.id) ?? null)
      : null;

  const activePredefined = selectedCustom ? null : (selectedPredefined ?? VITAL_SIGN_TYPES[0]);

  const handleSelectPredefined = (key: PredefinedVitalSignTypeKey) => {
    setSelectedChoice({ kind: 'predefined', key });
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
  };

  const handleSelectCustom = (id: string) => {
    setSelectedChoice({ kind: 'custom', id });
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
  };

  const parsedPrimary = parseVitalNumberInput(primaryVal);
  const parsedSecondary = parseVitalNumberInput(secondaryVal);

  const isRecordFormValid = selectedCustom
    ? parsedPrimary !== null
    : activePredefined?.isDual
      ? parsedPrimary !== null && parsedSecondary !== null
      : parsedPrimary !== null;

  const resetCustomDraft = () => {
    setCustomName('');
    setCustomUnit('');
    setCustomNameError(null);
    setCustomUnitError(null);
    setCustomFormError(null);
    setIsCreatingCustom(false);
  };

  const resetFields = () => {
    setMode('record');
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
    setAttachments([]);
    setCreatedFallback(null);
    resetCustomDraft();
  };

  const handleClose = () => {
    for (const draft of attachments) {
      cleanupTempAttachmentUri(draft.localUri);
    }
    resetFields();
    onClose();
  };

  const handleOpenCreateCustom = () => {
    setIsDropdownOpen(false);
    resetCustomDraft();
    setMode('create_custom');
  };

  const validationMessageFor = (code: CustomVitalValidationErrorCode): string => {
    switch (code) {
      case 'NAME_REQUIRED':
        return t('customVitals.errors.nameRequired');
      case 'NAME_TOO_LONG':
        return t('customVitals.errors.nameTooLong', { max: CUSTOM_VITAL_NAME_MAX });
      case 'NAME_DUPLICATE':
        return t('customVitals.errors.nameDuplicate');
      case 'UNIT_TOO_LONG':
        return t('customVitals.errors.unitTooLong', { max: CUSTOM_VITAL_UNIT_MAX });
    }
  };

  const handleCreateCustomSubmit = async () => {
    if (!onCreateCustomVitalType || isCreatingCustom) {
      return;
    }
    setCustomNameError(null);
    setCustomUnitError(null);
    setCustomFormError(null);
    setIsCreatingCustom(true);

    try {
      const result = await onCreateCustomVitalType({
        name: customName,
        unit: customUnit,
      });
      if (!result.ok) {
        if ('message' in result) {
          setCustomFormError(result.message);
        } else {
          const message = validationMessageFor(result.code);
          if (result.field === 'unit') {
            setCustomUnitError(message);
          } else {
            setCustomNameError(message);
          }
        }
        return;
      }

      setCreatedFallback(result.item);
      setSelectedChoice({ kind: 'custom', id: result.item.id });
      setPrimaryVal('');
      setSecondaryVal('');
      resetCustomDraft();
      setMode('record');
    } catch {
      setCustomFormError(t('customVitals.errors.saveFailed'));
    } finally {
      setIsCreatingCustom(false);
    }
  };

  const handleSubmit = () => {
    if (!isRecordFormValid || parsedPrimary === null) {
      return;
    }

    const submittedAttachments = attachments;

    if (selectedCustom) {
      resetFields();
      onSave({
        type: 'CUSTOM',
        label: selectedCustom.name,
        unit: selectedCustom.unit,
        valueDisplay: primaryVal.trim(),
        primaryValue: parsedPrimary,
        secondaryValue: null,
        customVitalTypeId: selectedCustom.id,
        customName: selectedCustom.name,
        attachments: submittedAttachments,
      });
      onClose();
      return;
    }

    if (!activePredefined) {
      return;
    }

    const valueDisplay = activePredefined.isDual
      ? `${primaryVal.trim()}/${secondaryVal.trim()}`
      : primaryVal.trim();

    resetFields();
    onSave({
      type: activePredefined.key,
      label: activePredefined.label,
      unit: activePredefined.unit,
      valueDisplay,
      primaryValue: parsedPrimary,
      secondaryValue: activePredefined.isDual && parsedSecondary !== null ? parsedSecondary : null,
      attachments: submittedAttachments,
    });
    onClose();
  };

  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.48)';

  const triggerLabel = selectedCustom
    ? formatCustomVitalSelectorLabel(selectedCustom.name, selectedCustom.unit)
    : activePredefined
      ? getVitalSignDisplayLabel(activePredefined.key, activePredefined.label)
      : '';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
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
        <View className="flex-1 flex-row items-center gap-2">
          {mode === 'create_custom' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('customVitals.form.backA11y')}
              onPress={() => setMode('record')}
              className="h-8 w-8 items-center justify-center rounded-full bg-card-gray active:opacity-75"
            >
              <ArrowLeft size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            </Pressable>
          ) : null}
          <AppText variant="subtitle" tone="brandDark" className="flex-1" numberOfLines={2}>
            {mode === 'create_custom' ? t('customVitals.form.title') : t('vitalForm.title')}
          </AppText>
        </View>
        <View className="shrink-0 flex-row items-center gap-1.5">
          <SyncStatusBadge variant="compact" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:a11y.closeModal')}
            onPress={handleClose}
            className="h-8 w-8 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          >
            <X size={16} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
        {mode === 'create_custom' ? (
          <View className="gap-4 pb-2">
            <Input
              label={t('customVitals.form.nameLabel')}
              placeholder={t('customVitals.form.namePlaceholder')}
              value={customName}
              maxLength={CUSTOM_VITAL_NAME_MAX}
              error={customNameError}
              onChangeText={(text) => {
                setCustomName(text);
                if (customNameError) setCustomNameError(null);
                if (customFormError) setCustomFormError(null);
              }}
            />

            <Input
              label={t('customVitals.form.unitLabel')}
              placeholder={t('customVitals.form.unitPlaceholder')}
              helperText={t('customVitals.form.unitHelper')}
              value={customUnit}
              maxLength={CUSTOM_VITAL_UNIT_MAX}
              error={customUnitError}
              onChangeText={(text) => {
                setCustomUnit(text);
                if (customUnitError) setCustomUnitError(null);
                if (customFormError) setCustomFormError(null);
              }}
            />

            {customFormError ? (
              <AppText variant="body2" tone="danger">
                {customFormError}
              </AppText>
            ) : null}

            <View className="mt-1 gap-2.5">
              <Button
                label={t('customVitals.form.submit')}
                variant="primary"
                size="lg"
                fullWidth
                loading={isCreatingCustom}
                disabled={isCreatingCustom || !cleanCustomVitalText(customName)}
                onPress={() => void handleCreateCustomSubmit()}
              />
              <Button
                label={t('customVitals.form.cancel')}
                variant="ghost"
                size="md"
                fullWidth
                disabled={isCreatingCustom}
                onPress={() => setMode('record')}
              />
            </View>
          </View>
        ) : (
          <View className="gap-4 pb-2">
            <View className="gap-1.5">
              <Text className="font-sans-medium text-[13px] text-ink-muted">
                {t('vitalForm.typeLabel')}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('vitalForm.selectTypeA11y')}
                onPress={() => setIsDropdownOpen((prev) => !prev)}
                className="min-h-[46px] flex-row items-center justify-between gap-2 rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 active:bg-brand-soft/40"
              >
                <View className="min-w-0 flex-1 flex-row items-center gap-2">
                  <Text numberOfLines={1} className="shrink font-sans-medium text-[15px] text-ink">
                    {triggerLabel}
                  </Text>
                  {selectedCustom ? (
                    <Badge
                      label={t('customVitals.badge')}
                      tone="brand"
                      className="px-2 py-0.5"
                      textClassName="text-[10px] leading-[14px]"
                    />
                  ) : null}
                </View>
                <ChevronDown
                  size={18}
                  color={theme.neutral.muted}
                  strokeWidth={iconStrokes.regular}
                />
              </Pressable>

              {isDropdownOpen ? (
                <View className="overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
                  {VITAL_SIGN_TYPES.map((typeDef, index) => {
                    const isSelected = !selectedCustom && typeDef.key === activePredefined?.key;
                    const displayLabel = getVitalSignDisplayLabel(typeDef.key, typeDef.label);
                    return (
                      <Pressable
                        key={typeDef.key}
                        onPress={() => handleSelectPredefined(typeDef.key)}
                        className={[
                          'flex-row items-center justify-between px-4 py-3 active:opacity-75',
                          index > 0 ? 'border-t border-brand-border/40' : '',
                          isSelected ? 'bg-brand-soft' : 'bg-surface',
                        ].join(' ')}
                      >
                        <Text
                          className={[
                            'flex-1 text-[14px]',
                            isSelected
                              ? 'font-sans-semibold text-brand-dark'
                              : 'font-sans text-ink',
                          ].join(' ')}
                        >
                          {displayLabel} ({formatVitalUnit(typeDef.unit)})
                        </Text>
                        {isSelected ? (
                          <Check
                            size={16}
                            color={theme.brand.dark}
                            strokeWidth={iconStrokes.active}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}

                  {availableCustomVitals.map((custom) => {
                    const isSelected = selectedCustom?.id === custom.id;
                    return (
                      <Pressable
                        key={custom.id}
                        onPress={() => handleSelectCustom(custom.id)}
                        className={[
                          'flex-row items-center justify-between gap-2 border-t border-brand-border/40 px-4 py-3 active:opacity-75',
                          isSelected ? 'bg-brand-soft' : 'bg-surface',
                        ].join(' ')}
                      >
                        <View className="min-w-0 flex-1 flex-row items-center gap-2">
                          <Text
                            numberOfLines={1}
                            className={[
                              'shrink text-[14px]',
                              isSelected
                                ? 'font-sans-semibold text-brand-dark'
                                : 'font-sans text-ink',
                            ].join(' ')}
                          >
                            {formatCustomVitalSelectorLabel(custom.name, custom.unit)}
                          </Text>
                          <Badge
                            label={t('customVitals.badge')}
                            tone="brand"
                            className="px-2 py-0.5"
                            textClassName="text-[10px] leading-[14px]"
                          />
                        </View>
                        {isSelected ? (
                          <Check
                            size={16}
                            color={theme.brand.dark}
                            strokeWidth={iconStrokes.active}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}

                  {onCreateCustomVitalType ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('customVitals.addActionA11y')}
                      onPress={handleOpenCreateCustom}
                      className="flex-row items-center gap-2 border-t border-brand-border bg-brand-soft/40 px-4 py-3 active:opacity-75"
                    >
                      <Plus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.active} />
                      <Text className="font-sans-semibold text-[14px] text-brand-dark">
                        {t('customVitals.addAction')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : onCreateCustomVitalType ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('customVitals.addActionA11y')}
                  onPress={handleOpenCreateCustom}
                  className="flex-row items-center gap-1.5 self-start rounded-pill py-1 pr-2 active:opacity-75"
                >
                  <Plus size={14} color={theme.brand.dark} strokeWidth={iconStrokes.active} />
                  <Text className="font-sans-medium text-[13px] text-brand-dark">
                    {t('customVitals.addAction')}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {selectedCustom ? (
              <View className="gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink-muted">
                  {selectedCustom.unit
                    ? t('customVitals.record.valueLabelWithUnit', { unit: selectedCustom.unit })
                    : t('customVitals.record.valueLabel')}
                </Text>
                <TextInput
                  className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                  placeholder={t('customVitals.record.valuePlaceholder')}
                  placeholderTextColor={theme.neutral.muted}
                  keyboardType="decimal-pad"
                  value={primaryVal}
                  onChangeText={setPrimaryVal}
                />
                <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
                  {t('customVitals.record.noClinicalAlertsHint')}
                </Text>
              </View>
            ) : activePredefined?.isDual ? (
              <View className="flex-row gap-3">
                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[13px] text-ink-muted">
                    {activePredefined.primaryLabel}
                  </Text>
                  <TextInput
                    className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                    placeholder={activePredefined.primaryPlaceholder}
                    placeholderTextColor={theme.neutral.muted}
                    keyboardType="numeric"
                    value={primaryVal}
                    onChangeText={setPrimaryVal}
                  />
                </View>

                <View className="flex-1 gap-1.5">
                  <Text className="font-sans-medium text-[13px] text-ink-muted">
                    {activePredefined.secondaryLabel}
                  </Text>
                  <TextInput
                    className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                    placeholder={activePredefined.secondaryPlaceholder}
                    placeholderTextColor={theme.neutral.muted}
                    keyboardType="numeric"
                    value={secondaryVal}
                    onChangeText={setSecondaryVal}
                  />
                </View>
              </View>
            ) : (
              <View className="gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink-muted">
                  {activePredefined?.primaryLabel}
                </Text>
                <TextInput
                  className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                  placeholder={activePredefined?.primaryPlaceholder}
                  placeholderTextColor={theme.neutral.muted}
                  keyboardType="numeric"
                  value={primaryVal}
                  onChangeText={setPrimaryVal}
                />
              </View>
            )}

            <AttachmentPickerSection attachments={attachments} onChange={setAttachments} />

            <Button
              label={t('vitalForm.submit')}
              variant="primary"
              size="lg"
              fullWidth
              disabled={!isRecordFormValid}
              accessibilityLabel={t('vitalForm.submit')}
              onPress={handleSubmit}
              className="mt-2"
            />
          </View>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}
