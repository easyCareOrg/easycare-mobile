import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock } from 'lucide-react-native';
import type { AuthUser } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { AppText, Button, Card, IconBadge, Input, NoticeBanner } from '@/components/ds';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { correctOverdueTimeEntry } from '@/database/repositories/timeEntries';
import { isIsoDate } from '@/domain/recurrence';
import {
  MAX_CORRECTION_REASON_LENGTH,
  isOverdueOpenEntry,
  toLocalIsoDate,
  validateCorrectionInput,
  type TimeEntryView,
} from '@/domain/timeEntries';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useActiveOpenTimeEntry, useLiveClock } from '@/hooks/useTimeEntries';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { dateToTime, isValidTime } from '@/utils/time';

function combineLocalDateTimeMs(isoDate: string, hhMm: string): number | null {
  if (!isIsoDate(isoDate) || !isValidTime(hhMm)) {
    return null;
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hours, minutes] = hhMm.split(':').map(Number);
  const combined = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    combined.getFullYear() !== year ||
    combined.getMonth() !== month - 1 ||
    combined.getDate() !== day
  ) {
    return null;
  }
  return combined.getTime();
}

function initialExitDefaults(clockInAt: number): { date: string; time: string } {
  const suggestedMs = Math.min(clockInAt + 8 * 3_600_000, Date.now() - 60_000);
  const safeMs = Math.max(suggestedMs, clockInAt + 60_000);
  return {
    date: toLocalIsoDate(safeMs),
    time: dateToTime(new Date(safeMs)),
  };
}

function OverdueTimeEntryForm({
  user,
  openEntry,
  elderlyName,
}: {
  user: AuthUser;
  openEntry: TimeEntryView;
  elderlyName: string;
}) {
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('timeEntries');
  const [defaults] = useState(() => initialExitDefaults(openEntry.clockInAt));
  const [exitDate, setExitDate] = useState(defaults.date);
  const [exitTime, setExitTime] = useState(defaults.time);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const localeTag = getDateBcp47Tag(i18n.language);
  const startedLabel = new Date(openEntry.clockInAt).toLocaleString(localeTag, {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  async function handleSave() {
    if (saving) {
      return;
    }
    setError(null);
    const clockOutAt = combineLocalDateTimeMs(exitDate, exitTime);
    const currentNow = Date.now();
    if (clockOutAt === null) {
      setError(t('errors.validation.INVALID_CLOCK_OUT'));
      return;
    }
    const validationError = validateCorrectionInput(openEntry, clockOutAt, reason, currentNow);
    if (validationError) {
      setError(t(`errors.validation.${validationError}`));
      return;
    }

    setSaving(true);
    try {
      await correctOverdueTimeEntry({
        user,
        entryId: openEntry.id,
        clockOutAt,
        reason,
        nowMs: currentNow,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetModal
      visible
      onClose={() => {}}
      dismissDisabled
      dismissLabel={t('actions.close')}
      maxHeight="90%"
      sheetStyle={{ paddingTop: 18 }}
    >
      <View className="flex-row items-center gap-3">
        <IconBadge
          size={44}
          tone="warning"
          icon={
            <AlertTriangle
              size={iconSizes.md}
              color={theme.neutral.ink}
              strokeWidth={iconStrokes.regular}
            />
          }
        />
        <View className="min-w-0 flex-1">
          <AppText variant="subtitle" tone="ink" accessibilityRole="header">
            {t('overdue.title')}
          </AppText>
        </View>
      </View>

      <ScrollView
        className="mt-3"
        contentContainerClassName="gap-4 pb-2"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="body2" tone="muted">
          {t('overdue.subtitle')}
        </AppText>

        <Card variant="soft" className="gap-2 p-3.5">
          {elderlyName ? (
            <View className="flex-row items-center justify-between gap-2">
              <Text className="font-sans text-[12px] text-ink-muted">
                {t('overdue.elderlyLabel')}
              </Text>
              <Text className="font-sans-semibold text-[14px] text-ink">{elderlyName}</Text>
            </View>
          ) : null}
          <View className="flex-row items-center justify-between gap-2">
            <Text className="font-sans text-[12px] text-ink-muted">
              {t('overdue.startedAtLabel')}
            </Text>
            <View className="flex-row items-center gap-1.5">
              <Clock size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text className="font-sans-semibold text-[14px] text-brand-dark">{startedLabel}</Text>
            </View>
          </View>
        </Card>

        <View className="flex-row gap-3">
          <View className="flex-1 gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">
              {t('overdue.exitDateLabel')}
            </Text>
            <DatePickerField
              value={exitDate}
              minimumDate={toLocalIsoDate(openEntry.clockInAt)}
              onChange={(value) => {
                setExitDate(value);
                setError(null);
              }}
            />
          </View>
          <View className="w-[128px] gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">
              {t('overdue.exitTimeLabel')}
            </Text>
            <TimePickerField
              value={exitTime}
              onChange={(value) => {
                setExitTime(value);
                setError(null);
              }}
            />
          </View>
        </View>

        <Input
          label={t('overdue.reasonLabel')}
          placeholder={t('overdue.reasonPlaceholder')}
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setError(null);
          }}
          multiline
          maxLength={MAX_CORRECTION_REASON_LENGTH}
          editable={!saving}
          error={error}
        />

        <NoticeBanner message={t('overdue.hint')} />

        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={saving}
          label={t('actions.saveCorrection')}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

export function OverdueTimeEntryModal() {
  const { user, phase, isLoggingOut } = useAuth();
  const { elderlies } = useAvailableElderlies();
  const userId = phase === 'authenticated' && !isLoggingOut ? (user?.userId ?? null) : null;
  const { openEntry } = useActiveOpenTimeEntry(userId);
  const nowMs = useLiveClock(Boolean(openEntry));

  const isOverdue = Boolean(openEntry && isOverdueOpenEntry(openEntry, nowMs));

  const elderlyName = useMemo(() => {
    if (!openEntry) {
      return '';
    }
    const found = elderlies.find((item) => item.id === openEntry.elderlyId);
    return found ? `${found.firstName} ${found.lastName}`.trim() : '';
  }, [elderlies, openEntry]);

  if (!isOverdue || !openEntry || !user) {
    return null;
  }

  return (
    <OverdueTimeEntryForm
      key={openEntry.id}
      user={user}
      openEntry={openEntry}
      elderlyName={elderlyName}
    />
  );
}
