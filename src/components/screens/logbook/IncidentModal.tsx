import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { DraftAttachment } from '@/domain/attachments';
import { cleanupTempAttachmentUri } from '@/services/logbookAttachmentPrepare';
import { iconStrokes, useRoleTheme } from '@/theme';
import AttachmentPickerSection from './AttachmentPickerSection';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  SEVERITY_SELECTED_STYLES,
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
    attachments?: DraftAttachment[];
  }) => void;
}

export default function IncidentModal({ visible, onClose, onSave }: IncidentModalProps) {
  const { t } = useTranslation(['logbook', 'common']);
  const theme = useRoleTheme();
  const [severity, setSeverity] = useState<IncidentSeverityKey>('LOW');
  const [type, setType] = useState<IncidentTypeKey>('FALL');
  const [description, setDescription] = useState('');
  const [requiresMedicalAttention, setRequiresMedicalAttention] = useState(false);
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const selectedTypeDef = INCIDENT_TYPES.find((item) => item.key === type) ?? INCIDENT_TYPES[0];
  const isFormValid = description.trim().length > 0;

  const resetFields = () => {
    setIsDropdownOpen(false);
    setDescription('');
    setSeverity('LOW');
    setType('FALL');
    setRequiresMedicalAttention(false);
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

    const submittedAttachments = attachments;
    resetFields();
    onSave({
      type,
      severity,
      description: description.trim(),
      requiresMedicalAttention,
      attachments: submittedAttachments,
    });
    onClose();
  };

  const backdropColor =
    theme.variant === 'caregiver' ? 'rgba(139, 111, 160, 0.72)' : 'rgba(49, 49, 49, 0.45)';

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
          {t('incidentForm.title')}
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
          {/* Nivel de gravedad */}
          <View className="gap-2">
            <Text className="font-sans-medium text-[13px] text-ink-muted">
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
                    className="min-h-[44px] items-center justify-center rounded-compact py-2.5 active:opacity-80"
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

          {/* Tipo de incidencia */}
          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink-muted">
              {t('incidentForm.typeLabel')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('incidentForm.selectTypeA11y')}
              onPress={() => setIsDropdownOpen((prev) => !prev)}
              className="min-h-[46px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-2.5 active:bg-brand-soft/40"
            >
              <Text className="font-sans-medium text-[15px] text-ink">{selectedTypeDef.label}</Text>
              <ChevronDown
                size={18}
                color={theme.neutral.muted}
                strokeWidth={iconStrokes.regular}
              />
            </Pressable>

            {isDropdownOpen ? (
              <View className="overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
                {INCIDENT_TYPES.map((typeDef, index) => {
                  const isSelected = typeDef.key === type;
                  return (
                    <Pressable
                      key={typeDef.key}
                      onPress={() => {
                        setType(typeDef.key);
                        setIsDropdownOpen(false);
                      }}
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
                        {typeDef.label}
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

          {/* Descripción */}
          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink-muted">
              {t('incidentForm.descriptionLabel')}
            </Text>
            <TextInput
              className="min-h-[108px] rounded-compact border-[1.5px] border-brand-border bg-surface p-3.5 font-sans text-[15px] leading-[21px] text-ink"
              placeholder={t('incidentForm.descriptionPlaceholder')}
              placeholderTextColor={theme.neutral.muted}
              multiline
              numberOfLines={4}
              value={description}
              onChangeText={setDescription}
              textAlignVertical="top"
            />
          </View>

          {/* Requiere atención médica */}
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
            <Text className="font-sans-medium text-[14px] text-ink">
              {t('incidentForm.requiresMedicalAttention')}
            </Text>
          </Pressable>

          <AttachmentPickerSection attachments={attachments} onChange={setAttachments} />

          <Button
            label={t('incidentForm.submit')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!isFormValid}
            accessibilityLabel={t('incidentForm.submit')}
            onPress={handleSubmit}
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
