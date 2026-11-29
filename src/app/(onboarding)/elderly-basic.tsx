import { useRef, useState } from 'react';
import { Platform, Pressable, Text, type TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { AlertCircle, ArrowRight, Calendar, User, X } from 'lucide-react-native';
import { Badge, Button, Card, Input, NoticeBanner } from '@/components/ds';
import { OnboardingHeader, OnboardingScreenShell } from '@/components/onboarding';
import { useOnboardingWizard } from '@/context/OnboardingWizardContext';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { iconStrokes, useRoleTheme } from '@/theme';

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

function parseBirthDate(isoStr: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    const [year, month, day] = isoStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }
  // Default to a typical elderly reference year (1950)
  return new Date(1950, 0, 1);
}

function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function ElderlyBasicScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const router = useRouter();
  const theme = useRoleTheme();
  const { draft, setBasicInfo } = useOnboardingWizard();

  const [firstName, setFirstName] = useState(draft.firstName);
  const [lastName, setLastName] = useState(draft.lastName);
  const [birthDate, setBirthDate] = useState(draft.birthDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isIosPickerOpen, setIosPickerOpen] = useState(false);

  const lastNameInputRef = useRef<TextInput>(null);
  const birthDateInputRef = useRef<TextInput>(null);

  function handleBirthDateChange(text: string) {
    setError(null);
    const digitsOnly = text.replace(/\D/g, '');
    if (digitsOnly.length === 8 && !text.includes('-')) {
      const formatted = `${digitsOnly.slice(0, 4)}-${digitsOnly.slice(4, 6)}-${digitsOnly.slice(6, 8)}`;
      setBirthDate(formatted);
      return;
    }
    setBirthDate(text);
  }

  function openDatePicker() {
    try {
      if (Platform.OS === 'android' && picker?.DateTimePickerAndroid) {
        const current = parseBirthDate(birthDate);
        picker.DateTimePickerAndroid.open({
          value: current,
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
        birthDateInputRef.current?.focus();
      }
    } catch {
      birthDateInputRef.current?.focus();
    }
  }

  function handleContinue() {
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedBirth = birthDate.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError(t('elderlyForm.errors.nameRequired'));
      return;
    }
    if (trimmedBirth && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedBirth)) {
      setError(t('elderlyBasic.errors.invalidDateFormat'));
      return;
    }

    setBasicInfo({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      birthDate: trimmedBirth || null,
    });
    router.push('/elderly-medical' as Href);
  }

  return (
    <OnboardingScreenShell
      keyboardAvoiding
      header={
        <OnboardingHeader
          step={1}
          totalSteps={4}
          title={t('elderlyBasic.title')}
          subtitle={t('elderlyBasic.subtitle')}
        />
      }
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          label={t('common:actions.continue')}
          accessibilityLabel={t('elderlyBasic.continueA11y')}
          rightIcon={
            <ArrowRight size={18} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
          }
          onPress={handleContinue}
        />
      }
    >
      <View className="w-full gap-4">
        <Card variant="outlined" className="gap-4 p-5">
          {/* Field: First Name */}
          <Input
            label={t('elderlyForm.fields.firstNameRequired')}
            leftIcon={
              <User size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
            }
            rightAccessory={
              firstName.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('elderlyBasic.clearFirstName')}
                  onPress={() => setFirstName('')}
                  hitSlop={8}
                  className="h-6 w-6 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                >
                  <X size={13} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                </Pressable>
              ) : null
            }
            placeholder={t('elderlyForm.fields.firstNamePlaceholder')}
            value={firstName}
            onChangeText={(val) => {
              setFirstName(val);
              if (error) setError(null);
            }}
            autoComplete="given-name"
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => lastNameInputRef.current?.focus()}
          />

          {/* Field: Last Name */}
          <Input
            inputRef={lastNameInputRef}
            label={t('elderlyForm.fields.lastNameRequired')}
            leftIcon={
              <User size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
            }
            rightAccessory={
              lastName.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('elderlyBasic.clearLastName')}
                  onPress={() => setLastName('')}
                  hitSlop={8}
                  className="h-6 w-6 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                >
                  <X size={13} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                </Pressable>
              ) : null
            }
            placeholder={t('elderlyForm.fields.lastNamePlaceholder')}
            value={lastName}
            onChangeText={(val) => {
              setLastName(val);
              if (error) setError(null);
            }}
            autoComplete="family-name"
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => birthDateInputRef.current?.focus()}
          />

          {/* Field: Birth Date (Optional) */}
          <View className="gap-1.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="font-sans-medium text-[13px] text-ink">
                {t('elderlyForm.fields.birthDate')}
              </Text>
              <Badge
                label={t('elderlyForm.optional')}
                tone="neutral"
                className="px-2.5 py-0.5"
                textClassName="text-[11px]"
              />
            </View>

            <Input
              inputRef={birthDateInputRef}
              leftIcon={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('elderlyForm.calendar.open')}
                  hitSlop={8}
                  onPress={openDatePicker}
                  className="items-center justify-center active:opacity-70"
                >
                  <Calendar
                    size={18}
                    color={picker ? theme.brand.dark : theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
              }
              rightAccessory={
                <View className="flex-row items-center gap-1.5">
                  {birthDate.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('elderlyForm.calendar.clearBirthDate')}
                      onPress={() => setBirthDate('')}
                      hitSlop={8}
                      className="h-6 w-6 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                    >
                      <X size={13} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                    </Pressable>
                  ) : null}
                  {picker ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('elderlyForm.calendar.open')}
                      onPress={openDatePicker}
                      hitSlop={6}
                      className="rounded-pill bg-brand-soft px-3 py-1 active:opacity-80"
                    >
                      <Text className="font-sans-medium text-[12px] text-brand-dark">
                        {t('elderlyForm.calendar.label')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              }
              placeholder={t('elderlyForm.fields.birthDatePlaceholder')}
              value={birthDate}
              onChangeText={handleBirthDateChange}
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              returnKeyType="done"
              onSubmitEditing={handleContinue}
              helperText={t('elderlyBasic.birthDateHelper')}
            />

            {/* iOS Inline Picker if open */}
            {Platform.OS === 'ios' && isIosPickerOpen && picker?.default ? (
              <Card variant="soft" className="mt-2 gap-2 p-3">
                <View className="flex-row items-center justify-between border-b border-brand-border/50 pb-2">
                  <Text className="font-sans-medium text-[12px] text-brand-dark">
                    {t('elderlyForm.calendar.selectDate')}
                  </Text>
                  <Button
                    label={t('elderlyForm.calendar.done')}
                    variant="primary"
                    size="sm"
                    onPress={() => setIosPickerOpen(false)}
                  />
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
              </Card>
            ) : null}
          </View>
        </Card>

        <NoticeBanner message={t('elderlyBasic.notice')} />

        {error ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
          >
            <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
              {error}
            </Text>
          </View>
        ) : null}
      </View>
    </OnboardingScreenShell>
  );
}
