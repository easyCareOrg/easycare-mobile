import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Input } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { iconStrokes, useRoleTheme } from '@/theme';

export type TaskSheetOutcome = 'COMPLETED' | 'SKIPPED';

interface TaskActionSheetProps {
  outcome: TaskSheetOutcome;
  taskTitle?: string;
  initialNote?: string;
  allowOutcomeSwitch?: boolean;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (note: string, outcome: TaskSheetOutcome) => void;
  onClose: () => void;
}

const COPY = {
  COMPLETED: { keyPrefix: 'completed', required: false },
  SKIPPED: { keyPrefix: 'skipped', required: true },
} as const;

/** Modal inferior para completar u omitir una tarea. Se monta al abrir y se desmonta al cerrar. */
export function TaskActionSheet({
  outcome: initialOutcome,
  taskTitle,
  initialNote = '',
  allowOutcomeSwitch = false,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: TaskActionSheetProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['activities', 'common']);
  const [selectedOutcome, setSelectedOutcome] = useState<TaskSheetOutcome>(initialOutcome);
  const [note, setNote] = useState(initialOutcome === 'COMPLETED' ? initialNote : '');

  const copy = COPY[selectedOutcome];
  const copyKey = copy.keyPrefix;
  const canSubmit = !isSaving && (!copy.required || note.trim().length > 0);

  function switchOutcome(next: TaskSheetOutcome) {
    if (next === selectedOutcome || isSaving) {
      return;
    }
    setSelectedOutcome(next);
    if (next === 'SKIPPED' && note === initialNote) {
      setNote('');
    }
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

      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t(`taskSheet.${copyKey}.title`)}
          </AppText>
          {taskTitle ? (
            <Text className="mt-1 font-sans-medium text-[15px] leading-[20px] text-ink">
              {taskTitle}
            </Text>
          ) : null}
        </View>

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

      {allowOutcomeSwitch ? (
        <View className="mt-4 flex-row gap-2 rounded-pill bg-card-gray p-1">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: selectedOutcome === 'COMPLETED' }}
            disabled={isSaving}
            onPress={() => switchOutcome('COMPLETED')}
            className={[
              'flex-1 items-center justify-center rounded-pill px-2 py-2',
              selectedOutcome === 'COMPLETED' ? 'bg-brand-border' : 'bg-transparent',
            ].join(' ')}
          >
            <Text
              textBreakStrategy="simple"
              className={[
                'text-center font-sans-medium text-[14px] leading-[18px]',
                selectedOutcome === 'COMPLETED' ? 'text-brand-dark' : 'text-ink-muted',
              ].join(' ')}
            >
              {t('taskSheet.completedOption')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: selectedOutcome === 'SKIPPED' }}
            disabled={isSaving}
            onPress={() => switchOutcome('SKIPPED')}
            className={[
              'flex-1 items-center justify-center rounded-pill px-2 py-2',
              selectedOutcome === 'SKIPPED' ? 'bg-red-100' : 'bg-transparent',
            ].join(' ')}
          >
            <Text
              textBreakStrategy="simple"
              className={[
                'text-center font-sans-medium text-[14px] leading-[18px]',
                selectedOutcome === 'SKIPPED' ? 'text-red-700' : 'text-ink-muted',
              ].join(' ')}
            >
              {t('taskSheet.skipOption')}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Text className="mt-4 font-sans text-[14px] leading-[20px] text-ink-muted">
        {t(`taskSheet.${copyKey}.hint`)}
      </Text>

      <Input
        autoFocus
        containerClassName="mt-4"
        label={t(`taskSheet.${copyKey}.label`)}
        maxLength={500}
        multiline
        onChangeText={setNote}
        placeholder={t(`taskSheet.${copyKey}.placeholder`)}
        value={note}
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
          label={isSaving ? t('common:status.saving') : t(`taskSheet.${copyKey}.submit`)}
          variant={selectedOutcome === 'SKIPPED' ? 'danger' : 'primary'}
          size="md"
          loading={isSaving}
          disabled={!canSubmit}
          onPress={() => onSubmit(note, selectedOutcome)}
          className="flex-[1.4]"
        />
      </View>
    </BottomSheetModal>
  );
}
