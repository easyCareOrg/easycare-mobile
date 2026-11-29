import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowRight, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Badge, Button, Input } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { formatActivityHeaderDate, validateStandaloneTaskTitle } from '@/domain/activities';
import { iconStrokes, useRoleTheme } from '@/theme';

export type StandaloneTaskDraft = {
  title: string;
  notes: string;
};

type StandaloneTaskFormSheetProps = {
  scheduledDate: string;
  isSaving: boolean;
  errorMessage: string | null;
  canSwitchToRoutine?: boolean;
  onSwitchToRoutine?: () => void;
  onSubmit: (draft: StandaloneTaskDraft) => void;
  onClose: () => void;
};

/**
 * Lightweight modal to add a one-off `daily_task` (`routine_id = null`) on the selected day.
 * Supported for both Caregiver and Coordinator roles in `SyncPushGuard`.
 */
export function StandaloneTaskFormSheet({
  scheduledDate,
  isSaving,
  errorMessage,
  canSwitchToRoutine = false,
  onSwitchToRoutine,
  onSubmit,
  onClose,
}: StandaloneTaskFormSheetProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['activities', 'common']);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);

  const titleError = validateStandaloneTaskTitle(title);
  const canSubmit = !isSaving && titleError === null;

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
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header" className="flex-1">
          {t('standaloneForm.title')}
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

      <View className="mt-2.5 flex-row items-center gap-2">
        <Badge label={formatActivityHeaderDate(scheduledDate)} tone="brand" />
        <Text className="font-sans text-[12px] text-ink-muted">{t('standaloneForm.oneOff')}</Text>
      </View>

      <Input
        autoFocus
        containerClassName="mt-4"
        label={t('standaloneForm.nameLabel')}
        maxLength={120}
        onBlur={() => setTouched(true)}
        onChangeText={setTitle}
        placeholder={t('standaloneForm.namePlaceholder')}
        error={touched ? titleError : null}
        value={title}
      />

      <Input
        containerClassName="mt-4"
        label={t('standaloneForm.notesLabel')}
        maxLength={500}
        multiline
        onChangeText={setNotes}
        placeholder={t('standaloneForm.notesPlaceholder')}
        value={notes}
      />

      {canSwitchToRoutine && onSwitchToRoutine ? (
        <Pressable
          accessibilityRole="button"
          onPress={onSwitchToRoutine}
          className="mt-3 flex-row items-center justify-between rounded-compact bg-brand-soft px-3.5 py-2.5 active:opacity-80"
        >
          <Text className="flex-1 font-sans-medium text-[13px] text-brand-dark">
            {t('standaloneForm.switchToRoutine')}
          </Text>
          <ArrowRight size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        </Pressable>
      ) : null}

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

      <View className="mt-5 flex-row gap-3">
        <Button
          label={t('common:actions.cancel')}
          variant="outline"
          size="md"
          disabled={isSaving}
          onPress={onClose}
          className="flex-1"
        />
        <Button
          label={isSaving ? t('common:status.saving') : t('standaloneForm.submit')}
          variant="primary"
          size="md"
          loading={isSaving}
          disabled={!canSubmit}
          onPress={() => onSubmit({ title: title.trim(), notes: notes.trim() })}
          className="flex-1"
        />
      </View>
    </BottomSheetModal>
  );
}
