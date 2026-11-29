import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  Activity,
  AlertCircle,
  Calendar,
  Check,
  CreditCard,
  Droplet,
  Phone,
  Plus,
  ShieldAlert,
  Stethoscope,
  User,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { createCircle, isApiError, updateElderly } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  AppSwitch,
  AppText,
  Button,
  Card,
  CareCircleIcon,
  CaregiverHandIcon,
  IconBadge,
} from '@/components/ds';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import type { Elderly } from '@/database/models';
import { syncDatabase } from '@/database/sync';
import { toTelUri } from '@/domain/emergencyCard';
import { joinList, listIncludes, parseList, toggleListItem } from '@/domain/textList';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, useRoleTheme } from '@/theme';
import { BottomSheetModal } from './BottomSheetModal';

type PickerModule = typeof import('@react-native-community/datetimepicker');

function loadPicker(): PickerModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-community/datetimepicker') as PickerModule;
  } catch {
    return null;
  }
}

const picker = loadPicker();

const BLOOD_ROW_1 = ['A+', 'A-', 'B+', 'B-'] as const;
const BLOOD_ROW_2 = ['AB+', 'AB-', 'O+', 'O-'] as const;

const QUICK_ALLERGY_KEYS = [
  'elderlyForm.quickAllergies.penicillin',
  'elderlyForm.quickAllergies.lactose',
  'elderlyForm.quickAllergies.nuts',
  'elderlyForm.quickAllergies.gluten',
  'elderlyForm.quickAllergies.nsaids',
  'elderlyForm.quickAllergies.pollen',
] as const;

const QUICK_PATHOLOGY_KEYS = [
  'elderlyForm.quickPathologies.hypertension',
  'elderlyForm.quickPathologies.type2Diabetes',
  'elderlyForm.quickPathologies.heartFailure',
  'elderlyForm.quickPathologies.copd',
  'elderlyForm.quickPathologies.dementia',
  'elderlyForm.quickPathologies.osteoarthritis',
] as const;

const UNKNOWN_BLOOD_TYPE = 'unknown';

const TOTAL_STEPS = 2;

function parseBirthDate(isoStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [year, month, day] = isoStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }
  return new Date(1950, 0, 1);
}

function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidPastOrPresentIsoDate(isoStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    return false;
  }
  const [year, month, day] = isoStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return false;
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return date <= today;
}

/** Empty or whitespace-only text is sent as null. */
function orNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

type Props = {
  visible: boolean;
  mode: 'create' | 'edit';
  elderly?: Elderly | null;
  onSaved?: (elderlyId: string) => void;
  onClose: () => void;
};

function FieldLabel({
  label,
  required = false,
  optional = false,
  icon: Icon,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  icon?: LucideIcon;
}) {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useRoleTheme();

  return (
    <View className="mb-1.5 flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
        {Icon ? (
          <Icon size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
        ) : null}
        <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
          {label}
          {required ? <Text className="text-brand-dark"> *</Text> : null}
        </Text>
      </View>
      {optional ? (
        <Text className="font-sans text-[11px] text-ink-muted">{t('elderlyForm.optional')}</Text>
      ) : null}
    </View>
  );
}

/** Quick chips plus free items that can be added and removed. Stored as a comma-separated list. */
function ChipListField({
  label,
  icon,
  quickOptions,
  items,
  onChange,
  draft,
  onDraftChange,
  placeholder,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  quickOptions: readonly string[];
  items: string[];
  onChange: (items: string[]) => void;
  /** Text typed but not added yet; owned by the form so it survives "Atrás" and is saved. */
  draft: string;
  onDraftChange: (draft: string) => void;
  placeholder: string;
  disabled: boolean;
}) {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useRoleTheme();
  const customItems = items.filter((item) => !listIncludes(quickOptions, item));

  function addDraft() {
    const additions = parseList(draft);
    if (additions.length === 0) return;
    onChange(parseList(joinList([...items, ...additions])));
    onDraftChange('');
  }

  return (
    <View>
      <FieldLabel label={label} icon={icon} optional />

      <View className="mb-2.5 flex-row flex-wrap gap-1.5">
        {quickOptions.map((tag) => {
          const selected = listIncludes(items, tag);
          return (
            <Pressable
              key={tag}
              accessibilityRole="button"
              accessibilityLabel={
                selected
                  ? t('elderlyForm.chips.remove', { item: tag })
                  : t('elderlyForm.chips.add', { item: tag })
              }
              accessibilityState={{ selected }}
              disabled={disabled}
              onPress={() => onChange(toggleListItem(items, tag))}
              className={`min-h-9 flex-row items-center gap-1 rounded-pill border px-3 py-1.5 ${
                selected ? 'border-brand-dark bg-brand-soft' : 'border-brand-border bg-surface'
              }`}
            >
              {selected ? (
                <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
              ) : (
                <Plus size={12} color={theme.neutral.muted} strokeWidth={2} />
              )}
              <Text
                className={`text-[12px] ${
                  selected ? 'font-sans-semibold text-brand-dark' : 'font-sans-medium text-ink'
                }`}
              >
                {tag}
              </Text>
            </Pressable>
          );
        })}
        {customItems.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="button"
            accessibilityLabel={t('elderlyForm.chips.remove', { item })}
            disabled={disabled}
            onPress={() => onChange(toggleListItem(items, item))}
            className="min-h-9 flex-row items-center gap-1 rounded-pill border border-brand-dark bg-brand-soft px-3 py-1.5"
          >
            <Text className="font-sans-semibold text-[12px] text-brand-dark">{item}</Text>
            <X size={12} color={theme.brand.dark} strokeWidth={2.5} />
          </Pressable>
        ))}
      </View>

      <View className="flex-row items-center gap-2">
        <TextInput
          className="min-h-11 flex-1 rounded-compact border border-brand-border bg-surface px-3.5 py-2.5 font-sans text-[15px] text-ink"
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={theme.neutral.muted}
          value={draft}
          onChangeText={onDraftChange}
          onSubmitEditing={addDraft}
          returnKeyType="done"
          blurOnSubmit={false}
          accessibilityLabel={t('elderlyForm.chips.addOtherA11y', { label: label.toLowerCase() })}
        />
        <Button
          label={t('common:actions.add')}
          accessibilityLabel={t('elderlyForm.chips.addToA11y', { label: label.toLowerCase() })}
          variant="primary"
          size="md"
          disabled={disabled || !draft.trim()}
          leftIcon={
            <Plus size={15} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
          }
          onPress={addDraft}
        />
      </View>
    </View>
  );
}

function ElderlyFormModalContent({
  mode,
  elderly = null,
  onSaved,
  onClose,
}: Omit<Props, 'visible'>) {
  const { t } = useTranslation(['onboarding', 'common']);
  const theme = useRoleTheme();
  const { updateAuthenticatedUser } = useAuth();
  const activeElderlyContext = useOptionalActiveElderly();
  const initial = mode === 'edit' ? elderly : null;

  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: identification
  const [firstName, setFirstName] = useState(initial?.firstName ?? '');
  const [lastName, setLastName] = useState(initial?.lastName ?? '');
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '');
  const [bloodType, setBloodType] = useState<string | null>(initial?.bloodType ?? null);
  const [sipNumber, setSipNumber] = useState(initial?.sipNumber ?? '');

  // Step 2: medical data
  const [allergies, setAllergies] = useState<string[]>(() => parseList(initial?.allergies));
  const [pathologies, setPathologies] = useState<string[]>(() => parseList(initial?.pathologies));
  const [allergyDraft, setAllergyDraft] = useState('');
  const [pathologyDraft, setPathologyDraft] = useState('');
  const [doctorName, setDoctorName] = useState(initial?.doctorName ?? '');
  const [doctorPhone, setDoctorPhone] = useState(initial?.doctorPhone ?? '');
  const [alsoCaregiver, setAlsoCaregiver] = useState(true);

  const [isIosPickerOpen, setIosPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sipError, setSipError] = useState<string | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const lastNameRef = useRef<TextInput>(null);
  const birthDateRef = useRef<TextInput>(null);
  const sipRef = useRef<TextInput>(null);
  const doctorPhoneRef = useRef<TextInput>(null);

  function handleBirthDateChange(text: string) {
    setError(null);
    const digitsOnly = text.replace(/\D/g, '');
    if (digitsOnly.length === 8 && !text.includes('-')) {
      setBirthDate(`${digitsOnly.slice(0, 4)}-${digitsOnly.slice(4, 6)}-${digitsOnly.slice(6, 8)}`);
      return;
    }
    setBirthDate(text);
  }

  function handleSipChange(text: string) {
    setSipNumber(text);
    setSipError(/^\d*$/.test(text.trim()) ? null : t('elderlyForm.errors.sipDigits'));
  }

  function openDatePicker() {
    if (Platform.OS === 'android' && picker?.DateTimePickerAndroid) {
      picker.DateTimePickerAndroid.open({
        value: parseBirthDate(birthDate),
        mode: 'date',
        maximumDate: new Date(),
        onChange: (event: DateTimePickerEvent, selectedDate?: Date) => {
          if (event.type === 'set' && selectedDate) {
            setBirthDate(toIsoDateString(selectedDate));
            setError(null);
          }
        },
      });
    } else if (Platform.OS === 'ios' && picker?.default) {
      setIosPickerOpen((prev) => !prev);
    } else {
      birthDateRef.current?.focus();
    }
  }

  /** Validates step 1; returns an error message or null. */
  function validateIdentification(): string | null {
    if (!firstName.trim() || !lastName.trim()) {
      return t('elderlyForm.errors.nameRequired');
    }
    const trimmedBirth = birthDate.trim();
    if (trimmedBirth && !isValidPastOrPresentIsoDate(trimmedBirth)) {
      return t('elderlyForm.errors.invalidBirthDate');
    }
    if (!/^\d*$/.test(sipNumber.trim())) {
      return t('elderlyForm.errors.sipDigits');
    }
    return null;
  }

  function goToStep(next: 1 | 2) {
    setError(null);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function handleNext() {
    const message = validateIdentification();
    if (message) {
      setError(message);
      return;
    }
    goToStep(2);
  }

  async function handleSubmit() {
    const identificationError = validateIdentification();
    if (identificationError) {
      goToStep(1);
      setError(identificationError);
      return;
    }
    const phone = orNull(doctorPhone);
    if (phone && !toTelUri(phone)) {
      setError(t('elderlyForm.errors.invalidDoctorPhone'));
      return;
    }

    const fields = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      birthDate: orNull(birthDate),
      bloodType: bloodType === UNKNOWN_BLOOD_TYPE ? null : bloodType,
      allergies: joinList([...allergies, allergyDraft]),
      sipNumber: orNull(sipNumber),
      pathologies: joinList([...pathologies, pathologyDraft]),
      doctorName: orNull(doctorName),
      doctorPhone: phone,
    };

    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'create') {
        const response = await createCircle({ ...fields, alsoCaregiver });
        await updateAuthenticatedUser(authUserFromAuthResponse(response.auth), {
          accessToken: response.auth.accessToken,
          refreshToken: response.auth.refreshToken ?? null,
        });
        activeElderlyContext?.setActiveElderlyId(response.elderlyId);
        try {
          await syncDatabase();
        } catch (syncErr) {
          console.warn(
            '[elderly-form] Sync after create failed; background sync will retry',
            syncErr,
          );
        }
        onSaved?.(response.elderlyId);
        onClose();
      } else {
        if (!elderly) {
          setError(t('elderlyForm.errors.notFound'));
          return;
        }
        await updateElderly(elderly.id, fields);
        await syncDatabase();
        onSaved?.(elderly.id);
        onClose();
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : mode === 'create'
            ? t('elderlyForm.errors.createFailed')
            : t('elderlyForm.errors.saveFailed'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const stepTitle =
    step === 1 ? t('elderlyForm.steps.identification') : t('elderlyForm.steps.medical');
  const quickAllergies = QUICK_ALLERGY_KEYS.map((key) => t(key));
  const quickPathologies = QUICK_PATHOLOGY_KEYS.map((key) => t(key));

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={submitting}
      dismissLabel={t('elderlyForm.dismissLabel')}
      maxHeight="90%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <IconBadge
            size={44}
            tone="brand"
            icon={<CareCircleIcon size={22} color={theme.brand.dark} />}
          />
          <View className="min-w-0 flex-1">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              {mode === 'create' ? t('elderlyForm.createTitle') : t('elderlyForm.editTitle')}
            </AppText>
            <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
              {mode === 'create' ? t('elderlyForm.createSubtitle') : t('elderlyForm.editSubtitle')}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          disabled={submitting}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View
        className="mt-4 gap-2"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('elderlyForm.steps.progressA11y', {
          step,
          total: TOTAL_STEPS,
          title: stepTitle,
        })}
        accessibilityValue={{ min: 1, max: TOTAL_STEPS, now: step }}
      >
        <View className="flex-row items-baseline justify-between">
          <Text className="font-sans-semibold text-[15px] text-ink">{stepTitle}</Text>
          <Text className="font-sans-semibold text-[12px] text-brand-dark">
            {t('elderlyForm.steps.progress', { step, total: TOTAL_STEPS })}
          </Text>
        </View>
        <View className="flex-row gap-1.5">
          {[1, 2].map((index) => (
            <View
              key={index}
              className={`h-1.5 flex-1 rounded-pill ${index <= step ? 'bg-brand-dark' : 'bg-card-gray'}`}
            />
          ))}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        className="mt-4"
        contentContainerClassName="gap-4 pb-3"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {step === 1 ? (
          <Card variant="muted" className="gap-3.5 p-4">
            <View>
              <FieldLabel label={t('elderlyForm.fields.firstName')} required />
              <View className="flex-row items-center rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                <User
                  size={17}
                  color={theme.neutral.muted}
                  strokeWidth={iconStrokes.regular}
                  style={{ marginRight: 8 }}
                />
                <TextInput
                  className="flex-1 font-sans text-[15px] text-ink"
                  placeholder={t('elderlyForm.fields.firstNamePlaceholder')}
                  placeholderTextColor={theme.neutral.muted}
                  value={firstName}
                  editable={!submitting}
                  accessibilityLabel={t('elderlyForm.fields.firstName')}
                  onChangeText={(val) => {
                    setFirstName(val);
                    if (error) setError(null);
                  }}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => lastNameRef.current?.focus()}
                />
              </View>
            </View>

            <View>
              <FieldLabel label={t('elderlyForm.fields.lastName')} required />
              <View className="flex-row items-center rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                <User
                  size={17}
                  color={theme.neutral.muted}
                  strokeWidth={iconStrokes.regular}
                  style={{ marginRight: 8 }}
                />
                <TextInput
                  ref={lastNameRef}
                  className="flex-1 font-sans text-[15px] text-ink"
                  placeholder={t('elderlyForm.fields.lastNamePlaceholder')}
                  placeholderTextColor={theme.neutral.muted}
                  value={lastName}
                  editable={!submitting}
                  accessibilityLabel={t('elderlyForm.fields.lastName')}
                  onChangeText={(val) => {
                    setLastName(val);
                    if (error) setError(null);
                  }}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => birthDateRef.current?.focus()}
                />
              </View>
            </View>

            <View>
              <FieldLabel label={t('elderlyForm.fields.birthDate')} optional />
              <View className="flex-row items-center rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                <Calendar
                  size={17}
                  color={theme.neutral.muted}
                  strokeWidth={iconStrokes.regular}
                  style={{ marginRight: 8 }}
                />
                <TextInput
                  ref={birthDateRef}
                  className="flex-1 font-sans text-[15px] text-ink"
                  placeholder={t('elderlyForm.fields.birthDatePlaceholder')}
                  placeholderTextColor={theme.neutral.muted}
                  value={birthDate}
                  editable={!submitting}
                  accessibilityLabel={t('elderlyForm.fields.birthDate')}
                  onChangeText={handleBirthDateChange}
                  autoCapitalize="none"
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="next"
                  onSubmitEditing={() => sipRef.current?.focus()}
                />
                {birthDate.length > 0 && !submitting ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('elderlyForm.calendar.clearBirthDate')}
                    onPress={() => setBirthDate('')}
                    hitSlop={8}
                    className="mr-1.5 rounded-full bg-card-gray p-1"
                  >
                    <X size={12} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                  </Pressable>
                ) : null}
                {picker ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('elderlyForm.calendar.open')}
                    disabled={submitting}
                    onPress={openDatePicker}
                    className="rounded-pill bg-brand-soft px-2.5 py-1 active:opacity-75"
                  >
                    <Text className="font-sans-semibold text-[12px] text-brand-dark">
                      {t('elderlyForm.calendar.label')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {Platform.OS === 'ios' && isIosPickerOpen && picker?.default ? (
                <View className="mt-2.5 rounded-compact border border-brand-border bg-brand-soft/60 p-3">
                  <View className="flex-row items-center justify-between border-b border-brand-border/60 pb-2">
                    <Text className="font-sans-semibold text-[12px] text-brand-dark">
                      {t('elderlyForm.calendar.selectDate')}
                    </Text>
                    <Pressable
                      onPress={() => setIosPickerOpen(false)}
                      className="rounded-pill bg-brand-dark px-3 py-1"
                    >
                      <Text className="font-sans-semibold text-[12px] text-white">
                        {t('elderlyForm.calendar.done')}
                      </Text>
                    </Pressable>
                  </View>
                  <picker.default
                    display="spinner"
                    locale={getDateBcp47Tag()}
                    maximumDate={new Date()}
                    mode="date"
                    value={parseBirthDate(birthDate)}
                    onChange={(_event: DateTimePickerEvent, selectedDate?: Date) => {
                      if (selectedDate) {
                        setBirthDate(toIsoDateString(selectedDate));
                        setError(null);
                      }
                    }}
                  />
                </View>
              ) : null}
            </View>

            <View>
              <FieldLabel label={t('elderlyForm.fields.bloodType')} icon={Droplet} optional />
              <View className="gap-2">
                {[BLOOD_ROW_1, BLOOD_ROW_2].map((row, rowIdx) => (
                  <View key={rowIdx} className="flex-row gap-2">
                    {row.map((option) => {
                      const selected = bloodType === option;
                      return (
                        <Pressable
                          key={option}
                          accessibilityRole="button"
                          accessibilityLabel={t('elderlyForm.fields.bloodTypeOption', {
                            type: option,
                          })}
                          accessibilityState={{ selected }}
                          disabled={submitting}
                          onPress={() => setBloodType(selected ? null : option)}
                          className={`h-11 flex-1 items-center justify-center rounded-compact border ${
                            selected
                              ? 'border-brand-dark bg-brand-dark'
                              : 'border-brand-border bg-surface'
                          }`}
                        >
                          <Text
                            className={`font-sans-semibold text-[14px] ${
                              selected ? 'text-white' : 'text-ink'
                            }`}
                          >
                            {option}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: bloodType === UNKNOWN_BLOOD_TYPE }}
                disabled={submitting}
                onPress={() =>
                  setBloodType(bloodType === UNKNOWN_BLOOD_TYPE ? null : UNKNOWN_BLOOD_TYPE)
                }
                className={`mt-2 min-h-11 flex-row items-center justify-center rounded-compact border px-3 py-2 ${
                  bloodType === UNKNOWN_BLOOD_TYPE
                    ? 'border-brand-dark bg-brand-soft'
                    : 'border-brand-border bg-surface'
                }`}
              >
                {bloodType === UNKNOWN_BLOOD_TYPE ? (
                  <Check size={13} color={theme.brand.dark} style={{ marginRight: 6 }} />
                ) : null}
                <Text
                  className={`font-sans-medium text-[12px] ${
                    bloodType === UNKNOWN_BLOOD_TYPE ? 'text-brand-dark' : 'text-ink-muted'
                  }`}
                >
                  {t('elderlyForm.fields.bloodTypeUnknown')}
                </Text>
              </Pressable>
            </View>

            <View>
              <FieldLabel label={t('elderlyForm.fields.sip')} icon={CreditCard} optional />
              <View
                className={`flex-row items-center rounded-compact border bg-surface px-3.5 py-2.5 ${
                  sipError ? 'border-red-300' : 'border-brand-border'
                }`}
              >
                <TextInput
                  ref={sipRef}
                  className="flex-1 font-sans text-[15px] tracking-wider text-ink"
                  placeholder={t('elderlyForm.fields.sipPlaceholder')}
                  placeholderTextColor={theme.neutral.muted}
                  value={sipNumber}
                  editable={!submitting}
                  accessibilityLabel={t('elderlyForm.fields.sipA11y')}
                  accessibilityHint={t('elderlyForm.fields.sipHint')}
                  onChangeText={handleSipChange}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={20}
                  returnKeyType="next"
                  onSubmitEditing={handleNext}
                />
              </View>
              {sipError ? (
                <Text
                  accessibilityLiveRegion="polite"
                  className="mt-1 font-sans text-[12px] text-red-700"
                >
                  {sipError}
                </Text>
              ) : null}
            </View>
          </Card>
        ) : (
          <>
            <Card variant="muted" className="gap-4 p-4">
              <ChipListField
                label={t('elderlyForm.fields.allergies')}
                icon={ShieldAlert}
                quickOptions={quickAllergies}
                items={allergies}
                onChange={setAllergies}
                draft={allergyDraft}
                onDraftChange={setAllergyDraft}
                placeholder={t('elderlyForm.fields.allergiesPlaceholder')}
                disabled={submitting}
              />
              <ChipListField
                label={t('elderlyForm.fields.pathologies')}
                icon={Activity}
                quickOptions={quickPathologies}
                items={pathologies}
                onChange={setPathologies}
                draft={pathologyDraft}
                onDraftChange={setPathologyDraft}
                placeholder={t('elderlyForm.fields.pathologiesPlaceholder')}
                disabled={submitting}
              />
            </Card>

            <Card variant="muted" className="gap-3 p-4">
              <View className="flex-row items-center gap-1.5">
                <Stethoscope size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-ink-muted">
                  {t('elderlyForm.fields.doctorSection')}
                </Text>
              </View>
              <View>
                <FieldLabel label={t('elderlyForm.fields.firstName')} optional />
                <View className="flex-row items-center rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                  <User
                    size={17}
                    color={theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    className="flex-1 font-sans text-[15px] text-ink"
                    placeholder={t('elderlyForm.fields.doctorNamePlaceholder')}
                    placeholderTextColor={theme.neutral.muted}
                    value={doctorName}
                    editable={!submitting}
                    accessibilityLabel={t('elderlyForm.fields.doctorNameA11y')}
                    onChangeText={setDoctorName}
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => doctorPhoneRef.current?.focus()}
                  />
                </View>
              </View>
              <View>
                <FieldLabel label={t('elderlyForm.fields.doctorPhone')} optional />
                <View className="flex-row items-center rounded-compact border border-brand-border bg-surface px-3.5 py-2.5">
                  <Phone
                    size={17}
                    color={theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                    style={{ marginRight: 8 }}
                  />
                  <TextInput
                    ref={doctorPhoneRef}
                    className="flex-1 font-sans text-[15px] text-ink"
                    placeholder="96 555 01 23"
                    placeholderTextColor={theme.neutral.muted}
                    value={doctorPhone}
                    editable={!submitting}
                    accessibilityLabel={t('elderlyForm.fields.doctorPhoneA11y')}
                    onChangeText={(val) => {
                      setDoctorPhone(val);
                      if (error) setError(null);
                    }}
                    keyboardType="phone-pad"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                </View>
              </View>
            </Card>

            {mode === 'create' ? (
              <Card variant="soft" className="flex-row items-center justify-between gap-3 p-4">
                <View className="min-w-0 flex-1 flex-row items-start gap-2.5">
                  <View className="mt-0.5 shrink-0">
                    <CaregiverHandIcon size={20} color={theme.brand.dark} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text className="font-sans-semibold text-[14px] text-ink">
                      {t('elderlyForm.alsoCaregiver.title')}
                    </Text>
                    <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink-muted">
                      {t('elderlyForm.alsoCaregiver.body')}
                    </Text>
                  </View>
                </View>
                <AppSwitch
                  accessibilityLabel={t('elderlyForm.alsoCaregiver.a11y')}
                  value={alsoCaregiver}
                  disabled={submitting}
                  onValueChange={setAlsoCaregiver}
                />
              </Card>
            ) : null}
          </>
        )}

        {error ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
          >
            <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
              {error}
            </Text>
          </View>
        ) : null}

        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button
              label={step === 1 ? t('common:actions.cancel') : t('elderlyForm.actions.back')}
              accessibilityLabel={
                step === 1 ? t('common:actions.cancel') : t('elderlyForm.actions.backA11y')
              }
              variant="outline"
              size="lg"
              fullWidth
              disabled={submitting}
              onPress={step === 1 ? onClose : () => goToStep(1)}
            />
          </View>

          <View className="flex-1">
            {step === 1 ? (
              <Button
                label={t('common:actions.next')}
                accessibilityLabel={t('elderlyForm.actions.nextA11y')}
                variant="primary"
                size="lg"
                fullWidth
                disabled={submitting}
                onPress={handleNext}
              />
            ) : (
              <Button
                label={submitting ? t('common:status.saving') : t('common:actions.save')}
                accessibilityLabel={
                  mode === 'create'
                    ? t('elderlyForm.actions.saveCreateA11y')
                    : t('elderlyForm.actions.saveEditA11y')
                }
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

export function ElderlyFormModal({ visible, ...rest }: Props) {
  if (!visible) {
    return null;
  }
  return <ElderlyFormModalContent key={`${rest.mode}-${rest.elderly?.id ?? 'new'}`} {...rest} />;
}
