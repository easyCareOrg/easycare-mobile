import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react-native';
import { AppText, Button, Input, SelectField } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { FORMAT_LABELS, FORMAT_OPTIONS, type MedicationFormat } from '@/constants/medication';
import { hasErrors, validateMedication, type MedicationDraft } from '@/domain/medication';
import { iconStrokes, useRoleTheme } from '@/theme';

export type MedicationSubmitAction = 'save' | 'saveAndPrescribe';

interface MedicationFormSheetProps {
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: MedicationDraft, action: MedicationSubmitAction) => void;
  onClose: () => void;
}

const EMPTY_DRAFT: MedicationDraft = { name: '', activeIngredient: '', format: 'PILL' };

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta lo escrito. */
export function MedicationFormSheet({
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: MedicationFormSheetProps) {
  const { t } = useTranslation(['medication', 'common']);
  const theme = useRoleTheme();
  const [draft, setDraft] = useState<MedicationDraft>(EMPTY_DRAFT);
  const [showErrors, setShowErrors] = useState(false);
  const errors = validateMedication(draft);

  function submit(action: MedicationSubmitAction) {
    if (isSaving) {
      return;
    }
    if (hasErrors(errors)) {
      setShowErrors(true);
      return;
    }
    onSubmit(draft, action);
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.45)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="flex-row items-center justify-between gap-2">
        <AppText
          variant="subtitle"
          tone="brandDark"
          accessibilityRole="header"
          className="flex-1"
          numberOfLines={2}
        >
          {t('health.newMedicationA11y')}
        </AppText>
        <View className="shrink-0 flex-row items-center gap-1.5">
          <SyncStatusBadge variant="compact" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.close')}
            disabled={isSaving}
            className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
            onPress={onClose}
          >
            <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Input
          containerClassName="mt-5"
          label={t('medicationForm.nameLabel')}
          accessibilityLabel={t('medicationForm.nameA11y')}
          maxLength={150}
          error={showErrors ? errors.name : null}
          onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
          placeholder={t('medicationForm.namePlaceholder')}
          value={draft.name}
        />

        <Input
          containerClassName="mt-4"
          label={t('medicationForm.activeIngredientLabel')}
          accessibilityLabel={t('medicationForm.activeIngredientA11y')}
          maxLength={150}
          error={showErrors ? errors.activeIngredient : null}
          onChangeText={(activeIngredient) =>
            setDraft((current) => ({ ...current, activeIngredient }))
          }
          placeholder={t('medicationForm.activeIngredientPlaceholder')}
          value={draft.activeIngredient}
        />

        <Text className="mb-1.5 mt-4 font-sans-medium text-[13px] text-ink">
          {t('medicationForm.formatLabel')}
        </Text>
        <SelectField
          label={t('medicationForm.formatA11y')}
          hasError={showErrors && Boolean(errors.format)}
          onChange={(format) =>
            setDraft((current) => ({ ...current, format: format as MedicationFormat }))
          }
          options={FORMAT_OPTIONS.map((format) => ({
            value: format,
            label: FORMAT_LABELS[format],
          }))}
          value={draft.format}
        />

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            className="mt-4 rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        <View className="mt-5 gap-2.5 pb-1">
          <Button
            label={isSaving ? t('common:status.saving') : t('medicationForm.saveAndPrescribe')}
            variant="primary"
            size="md"
            fullWidth
            loading={isSaving}
            onPress={() => submit('saveAndPrescribe')}
          />
          <Button
            label={t('medicationForm.saveOnly')}
            variant="brand"
            size="md"
            fullWidth
            disabled={isSaving}
            onPress={() => submit('save')}
          />
          <Button
            label={t('common:actions.cancel')}
            variant="outline"
            size="md"
            fullWidth
            disabled={isSaving}
            onPress={onClose}
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
