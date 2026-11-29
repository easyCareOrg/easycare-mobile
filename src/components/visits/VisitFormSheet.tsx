import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, X } from 'lucide-react-native';
import {
  AppText,
  Button,
  Input,
  NoticeBanner,
  SelectField,
  type SelectOption,
} from '@/components/ds';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { Visit } from '@/database/models';
import {
  HOME_LOCATION,
  LOCATION_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  PROFESSIONAL_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  findOverlappingVisits,
  formatOverlapWarning,
  homeLocationLabel,
  modalityLabel,
  normalizeVisitInput,
  validateVisitInput,
  type VisitInput,
  type VisitLike,
  type VisitModality,
} from '@/domain/visits';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  /** null when creating. */
  visit: Visit | null;
  today: string;
  /** Active circle members that can accompany or receive the professional. */
  attendeeOptions: SelectOption[];
  /** Other visits of the same elderly, for the overlap warning. */
  existing: readonly VisitLike[];
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (input: VisitInput) => void;
  onClose: () => void;
};

function FieldLabel({ children, required = false }: { children: ReactNode; required?: boolean }) {
  return (
    <Text className="font-sans-medium text-[13px] text-ink">
      {children}
      {required ? <Text className="text-brand-dark"> *</Text> : null}
    </Text>
  );
}

function initialDraft(
  visit: Visit | null,
  today: string,
  activeIds: ReadonlySet<string>,
): VisitInput {
  if (visit) {
    return {
      title: visit.title,
      professional: visit.professional,
      modality: visit.modality,
      visitDate: visit.visitDate,
      startTime: visit.startTime,
      endTime: visit.endTime,
      location: visit.location,
      // An attendee who is no longer active is cleared: the backend rejects keeping it.
      attendeeId: activeIds.has(visit.attendeeId) ? visit.attendeeId : '',
      notes: visit.notes,
    };
  }
  return {
    title: '',
    professional: null,
    modality: 'EXTERNAL',
    visitDate: today,
    startTime: '10:00',
    endTime: '11:00',
    location: null,
    attendeeId: '',
    notes: null,
  };
}

export function VisitFormSheet({
  visit,
  today,
  attendeeOptions,
  existing,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['shifts', 'common']);
  const isEditing = visit !== null;
  const staleAttendee =
    visit !== null && !attendeeOptions.some((option) => option.value === visit.attendeeId);
  const [draft, setDraft] = useState<VisitInput>(() =>
    initialDraft(visit, today, new Set(attendeeOptions.map((option) => option.value))),
  );
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  /** True once the selected attendee was dropped because they stopped being active. */
  const [attendeeDropped, setAttendeeDropped] = useState(false);

  // Memberships can change while the sheet is open (a sync revokes someone): never keep an
  // attendee the selector no longer offers, so the submit cannot send an inactive member.
  if (draft.attendeeId && !attendeeOptions.some((option) => option.value === draft.attendeeId)) {
    setDraft((current) => ({ ...current, attendeeId: '' }));
    setAttendeeDropped(true);
  }
  /** Date + times the user already confirmed despite the overlap. */
  const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
  const [showOverlap, setShowOverlap] = useState(false);

  const validationError = validateVisitInput(draft, {
    today,
    originalDate: visit?.visitDate ?? null,
  });
  const overlaps = useMemo(
    () => findOverlappingVisits(draft, existing, visit?.id ?? null),
    [draft, existing, visit],
  );
  const overlapKey = `${draft.visitDate}|${draft.startTime}|${draft.endTime}`;
  const overlapMessage = formatOverlapWarning(overlaps);

  function update(patch: Partial<VisitInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    if ('visitDate' in patch || 'startTime' in patch || 'endTime' in patch) {
      setShowOverlap(false);
    }
  }

  function setModality(modality: VisitModality) {
    setDraft((current) => ({
      ...current,
      modality,
      // Home: fixed address. Back to external: the user must type the address.
      location:
        modality === 'HOME'
          ? HOME_LOCATION
          : current.location === HOME_LOCATION
            ? null
            : current.location,
    }));
  }

  function requestSave() {
    setAttemptedSubmit(true);
    if (validationError) {
      return;
    }
    if (overlaps.length > 0 && confirmedKey !== overlapKey) {
      setShowOverlap(true);
      return;
    }
    onSubmit(normalizeVisitInput(draft));
  }

  function saveAnyway() {
    setConfirmedKey(overlapKey);
    setShowOverlap(false);
    onSubmit(normalizeVisitInput(draft));
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.48)"
      keyboardAvoiding
      sheetStyle={{ paddingTop: 12, maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="mb-3 flex-row items-center justify-between gap-3">
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header" className="flex-1">
          {isEditing ? t('visits.form.editTitle') : t('visits.newVisit')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          disabled={isSaving}
          className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          onPress={onClose}
        >
          <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-4"
      >
        <Input
          label={t('visits.form.titleLabel')}
          editable={!isSaving}
          maxLength={TITLE_MAX_LENGTH}
          onChangeText={(title) => update({ title })}
          placeholder={t('visits.form.titlePlaceholder')}
          value={draft.title}
        />

        <Input
          label={t('visits.form.professionalLabel')}
          editable={!isSaving}
          maxLength={PROFESSIONAL_MAX_LENGTH}
          onChangeText={(professional) => update({ professional })}
          placeholder={t('visits.form.professionalPlaceholder')}
          value={draft.professional ?? ''}
        />

        <View className="gap-1.5">
          <FieldLabel required>{t('visits.form.modality')}</FieldLabel>
          <View className="flex-row gap-2.5">
            {(['EXTERNAL', 'HOME'] as const).map((value) => {
              const selected = draft.modality === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={isSaving}
                  onPress={() => setModality(value)}
                  className={`min-h-[46px] flex-1 items-center justify-center rounded-compact border-[1.5px] px-3 py-2 ${
                    selected
                      ? 'border-brand-dark bg-brand-soft'
                      : 'border-brand-border bg-surface active:bg-brand-soft/40'
                  }`}
                >
                  <Text
                    className={`text-center font-sans-semibold text-[14px] ${
                      selected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {modalityLabel(value)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-1.5">
          <FieldLabel required>{t('form.date')}</FieldLabel>
          <DatePickerField
            value={draft.visitDate}
            minimumDate={today}
            onChange={(visitDate) => update({ visitDate })}
          />
        </View>

        <View className="flex-row gap-3">
          <View className="flex-1 gap-1.5">
            <FieldLabel required>{t('visits.form.start')}</FieldLabel>
            <TimePickerField
              value={draft.startTime}
              onChange={(startTime) => update({ startTime })}
            />
          </View>
          <View className="flex-1 gap-1.5">
            <FieldLabel required>{t('visits.form.end')}</FieldLabel>
            <TimePickerField value={draft.endTime} onChange={(endTime) => update({ endTime })} />
          </View>
        </View>

        <Input
          label={
            draft.modality === 'EXTERNAL'
              ? t('visits.form.locationRequiredLabel')
              : t('visits.form.locationLabel')
          }
          editable={!isSaving && draft.modality === 'EXTERNAL'}
          maxLength={LOCATION_MAX_LENGTH}
          onChangeText={(location) => update({ location })}
          placeholder={t('visits.form.locationPlaceholder')}
          inputClassName={draft.modality === 'HOME' ? 'text-ink-muted' : undefined}
          helperText={
            draft.modality === 'HOME'
              ? t('visits.form.homeLocationHelper', { location: homeLocationLabel() })
              : undefined
          }
          value={draft.modality === 'HOME' ? homeLocationLabel() : (draft.location ?? '')}
        />

        <View className="gap-1.5">
          <FieldLabel required>{t('visits.form.attendee')}</FieldLabel>
          <SelectField
            label={t('visits.form.attendee')}
            options={attendeeOptions}
            value={draft.attendeeId || null}
            placeholder={t('visits.form.attendeePlaceholder')}
            emptyMessage={t('visits.form.attendeeEmpty')}
            hasError={attemptedSubmit && !draft.attendeeId}
            onChange={(attendeeId) => update({ attendeeId })}
          />
          {(staleAttendee || attendeeDropped) && !draft.attendeeId ? (
            <View accessibilityLiveRegion="polite" className="mt-1">
              <NoticeBanner message={t('visits.form.attendeeInactive')} />
            </View>
          ) : null}
        </View>

        <Input
          label={t('visits.form.notesLabel')}
          multiline
          editable={!isSaving}
          maxLength={NOTES_MAX_LENGTH}
          onChangeText={(notes) => update({ notes })}
          placeholder={t('visits.form.notesPlaceholder')}
          value={draft.notes ?? ''}
        />

        {attemptedSubmit && validationError ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {validationError}
            </AppText>
          </View>
        ) : null}

        {showOverlap && overlapMessage ? (
          <View
            accessibilityLiveRegion="assertive"
            className="gap-3 rounded-card border border-accent-yellow bg-accent-yellow-soft px-3.5 py-3"
          >
            <View className="flex-row items-start gap-2">
              <AlertTriangle
                color={theme.neutral.ink}
                size={iconSizes.sm}
                strokeWidth={iconStrokes.regular}
                style={{ marginTop: 2 }}
              />
              <Text className="flex-1 font-sans-semibold text-[13px] leading-[19px] text-ink">
                {overlapMessage}
              </Text>
            </View>
            <Text className="font-sans text-[13px] leading-[18px] text-ink">
              {t('visits.form.overlapQuestion')}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Button
                label={t('visits.form.fixTime')}
                variant="outline"
                size="sm"
                disabled={isSaving}
                onPress={() => setShowOverlap(false)}
                className="flex-1"
              />
              <Button
                label={t('visits.form.saveAnyway')}
                variant="primary"
                size="sm"
                disabled={isSaving}
                onPress={saveAnyway}
                className="flex-1"
              />
            </View>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {errorMessage}
            </AppText>
          </View>
        ) : null}
      </ScrollView>

      <View className="mt-2 flex-row gap-3 border-t border-brand-border/40 pt-3">
        <Button
          label={t('common:actions.cancel')}
          accessibilityLabel={t('common:actions.cancel')}
          variant="outline"
          size="md"
          disabled={isSaving}
          onPress={onClose}
          className="flex-1"
        />
        <Button
          label={isSaving ? t('common:status.saving') : t('visits.form.save')}
          accessibilityLabel={t('visits.form.save')}
          variant="primary"
          size="md"
          loading={isSaving}
          disabled={isSaving}
          onPress={requestSave}
          className="flex-[1.35]"
        />
      </View>
    </BottomSheetModal>
  );
}
