import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { DraftAttachment } from '@/domain/attachments';
import { formatVitalUnit, getVitalSignDisplayLabel } from '@/domain/logbook';
import { cleanupTempAttachmentUri } from '@/services/logbookAttachmentPrepare';
import { iconStrokes, useRoleTheme } from '@/theme';
import AttachmentPickerSection from './AttachmentPickerSection';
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
    attachments?: DraftAttachment[];
  }) => void;
}

export default function VitalSignModal({ visible, onClose, onSave }: VitalSignModalProps) {
  const { t } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
  const [selectedKey, setSelectedKey] = useState<VitalSignTypeKey>('BLOOD_PRESSURE');
  const [primaryVal, setPrimaryVal] = useState('');
  const [secondaryVal, setSecondaryVal] = useState('');
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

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

  const resetFields = () => {
    setIsDropdownOpen(false);
    setPrimaryVal('');
    setSecondaryVal('');
    setAttachments([]);
  };

  const handleClose = () => {
    for (const draft of attachments) {
      cleanupTempAttachmentUri(draft.localUri);
    }
    resetFields();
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

    const submittedAttachments = attachments;
    resetFields();
    onSave({
      type: selectedType.key,
      label: selectedType.label,
      unit: selectedType.unit,
      valueDisplay,
      primaryValue: Number.isNaN(primaryNum) ? 0 : primaryNum,
      secondaryValue: secondaryNum !== null && !Number.isNaN(secondaryNum) ? secondaryNum : null,
      attachments: submittedAttachments,
    });
    onClose();
  };

  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.48)';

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
        <AppText variant="subtitle" tone="brandDark" className="flex-1" numberOfLines={2}>
          {t('vitalForm.title')}
        </AppText>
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
        <View className="gap-4 pb-2">
          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink-muted">
              {t('vitalForm.typeLabel')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('vitalForm.selectTypeA11y')}
              onPress={() => setIsDropdownOpen((prev) => !prev)}
              className="min-h-[46px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 active:bg-brand-soft/40"
            >
              <Text className="font-sans-medium text-[15px] text-ink">
                {getVitalSignDisplayLabel(selectedType.key, selectedType.label)}
              </Text>
              <ChevronDown
                size={18}
                color={theme.neutral.muted}
                strokeWidth={iconStrokes.regular}
              />
            </Pressable>

            {isDropdownOpen ? (
              <View className="overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
                {VITAL_SIGN_TYPES.map((typeDef, index) => {
                  const isSelected = typeDef.key === selectedType.key;
                  const displayLabel = getVitalSignDisplayLabel(typeDef.key, typeDef.label);
                  return (
                    <Pressable
                      key={typeDef.key}
                      onPress={() => handleSelectType(typeDef)}
                      className={[
                        'flex-row items-center justify-between px-4 py-3 active:opacity-75',
                        index > 0 ? 'border-t border-brand-border/40' : '',
                        isSelected ? 'bg-brand-soft' : 'bg-surface',
                      ].join(' ')}
                    >
                      <Text
                        className={[
                          'text-[14px]',
                          isSelected ? 'font-sans-semibold text-brand-dark' : 'font-sans text-ink',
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
              </View>
            ) : null}
          </View>

          {selectedType.isDual ? (
            <View className="flex-row gap-3">
              <View className="flex-1 gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink-muted">
                  {selectedType.primaryLabel}
                </Text>
                <TextInput
                  className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                  placeholder={selectedType.primaryPlaceholder}
                  placeholderTextColor={theme.neutral.muted}
                  keyboardType="numeric"
                  value={primaryVal}
                  onChangeText={setPrimaryVal}
                />
              </View>

              <View className="flex-1 gap-1.5">
                <Text className="font-sans-medium text-[13px] text-ink-muted">
                  {selectedType.secondaryLabel}
                </Text>
                <TextInput
                  className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                  placeholder={selectedType.secondaryPlaceholder}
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
                {selectedType.primaryLabel}
              </Text>
              <TextInput
                className="min-h-[46px] rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 font-sans text-[15px] text-ink"
                placeholder={selectedType.primaryPlaceholder}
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
            disabled={!isFormValid}
            accessibilityLabel={t('vitalForm.submit')}
            onPress={handleSubmit}
            className="mt-2"
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
