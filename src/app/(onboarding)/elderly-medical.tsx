import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Droplet, Plus, ShieldAlert, X } from 'lucide-react-native';
import { Badge, Button, Card, Input, NoticeBanner } from '@/components/ds';
import { OnboardingHeader, OnboardingScreenShell } from '@/components/onboarding';
import { useOnboardingWizard } from '@/context/OnboardingWizardContext';
import { joinList, listIncludes, parseList, toggleListItem } from '@/domain/textList';
import { iconStrokes, useRoleTheme } from '@/theme';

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

const UNKNOWN_BLOOD_TYPE = 'unknown';

export default function ElderlyMedicalScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const router = useRouter();
  const theme = useRoleTheme();
  const { draft, setMedicalInfo, clearMedicalInfo } = useOnboardingWizard();

  const [bloodType, setBloodType] = useState<string | null>(draft.bloodType);
  const [allergies, setAllergies] = useState(draft.allergies ?? '');

  function handleSelectBloodType(type: string) {
    setBloodType((current) => (current === type ? null : type));
  }

  function handleUnknownBloodType() {
    setBloodType((current) => (current === UNKNOWN_BLOOD_TYPE ? null : UNKNOWN_BLOOD_TYPE));
  }

  function isAllergySelected(tag: string): boolean {
    return listIncludes(parseList(allergies), tag);
  }

  function toggleQuickAllergy(tag: string) {
    setAllergies(joinList(toggleListItem(parseList(allergies), tag)) ?? '');
  }

  function goNext(skip: boolean) {
    if (skip) {
      clearMedicalInfo();
    } else {
      setMedicalInfo({
        bloodType: bloodType === UNKNOWN_BLOOD_TYPE ? null : bloodType,
        allergies: allergies.trim() || null,
      });
    }
    router.push('/my-role' as Href);
  }

  const personName = draft.firstName?.trim() || null;

  return (
    <OnboardingScreenShell
      keyboardAvoiding
      header={
        <OnboardingHeader
          step={2}
          totalSteps={4}
          title={
            personName
              ? t('elderlyMedical.titleWithName', { name: personName })
              : t('elderlyMedical.title')
          }
          subtitle={
            personName
              ? t('elderlyMedical.subtitleWithName', { name: personName })
              : t('elderlyMedical.subtitle')
          }
        />
      }
      footer={
        <View className="gap-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            label={t('common:actions.continue')}
            accessibilityLabel={t('elderlyMedical.continueA11y')}
            rightIcon={
              <ArrowRight
                size={18}
                color={theme.brand.onPrimary}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => goNext(false)}
          />

          <Button
            variant="ghost"
            size="sm"
            fullWidth
            label={t('elderlyMedical.skip')}
            accessibilityLabel={t('elderlyMedical.skip')}
            onPress={() => goNext(true)}
          />
        </View>
      }
    >
      <View className="w-full gap-4">
        {/* Blood Type Card */}
        <Card variant="outlined" className="gap-3.5 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Droplet size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text className="font-sans-medium text-[14px] text-ink">
                {t('elderlyForm.fields.bloodType')}
              </Text>
            </View>
            <Badge
              label={t('elderlyForm.optional')}
              tone="neutral"
              className="px-2.5 py-0.5"
              textClassName="text-[11px]"
            />
          </View>

          <View className="gap-2">
            {[BLOOD_ROW_1, BLOOD_ROW_2].map((row, rowIndex) => (
              <View key={rowIndex} className="flex-row gap-2">
                {row.map((option) => {
                  const selected = bloodType === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={t('elderlyForm.fields.bloodTypeOption', { type: option })}
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectBloodType(option)}
                      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.95 : 1 }] }]}
                      className={[
                        'h-12 flex-1 items-center justify-center rounded-compact border-[1.5px]',
                        selected
                          ? 'border-brand-dark bg-brand-dark'
                          : 'border-brand-border bg-brand-soft/50',
                      ].join(' ')}
                    >
                      <Text
                        className={[
                          'font-sans-semibold text-[15px]',
                          selected ? 'text-white' : 'text-ink',
                        ].join(' ')}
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
            accessibilityLabel={t('elderlyForm.fields.bloodTypeUnknownA11y')}
            accessibilityState={{ selected: bloodType === UNKNOWN_BLOOD_TYPE }}
            onPress={handleUnknownBloodType}
            style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
            className={[
              'min-h-[40px] flex-row items-center justify-center gap-2 rounded-pill border-[1.5px] px-4 py-2',
              bloodType === UNKNOWN_BLOOD_TYPE
                ? 'border-brand-dark bg-brand-soft'
                : 'border-brand-border bg-surface',
            ].join(' ')}
          >
            {bloodType === UNKNOWN_BLOOD_TYPE ? (
              <View className="h-4 w-4 items-center justify-center rounded-full bg-brand-dark">
                <Check size={11} color={theme.brand.onPrimary} strokeWidth={2.5} />
              </View>
            ) : null}
            <Text
              className={[
                'font-sans-medium text-[12px]',
                bloodType === UNKNOWN_BLOOD_TYPE ? 'text-brand-dark' : 'text-ink-muted',
              ].join(' ')}
            >
              {t('elderlyForm.fields.bloodTypeUnknown')}
            </Text>
          </Pressable>
        </Card>

        {/* Allergies Card */}
        <Card variant="outlined" className="gap-3.5 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <ShieldAlert size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text className="font-sans-medium text-[14px] text-ink">
                {t('elderlyForm.fields.allergies')}
              </Text>
            </View>
            <Badge
              label={t('elderlyForm.optional')}
              tone="neutral"
              className="px-2.5 py-0.5"
              textClassName="text-[11px]"
            />
          </View>

          <View className="flex-row flex-wrap gap-2">
            {QUICK_ALLERGY_KEYS.map((tagKey) => {
              const tag = t(tagKey);
              const selected = isAllergySelected(tag);
              return (
                <Pressable
                  key={tagKey}
                  accessibilityRole="button"
                  accessibilityLabel={t('elderlyMedical.addAllergyA11y', { tag })}
                  accessibilityState={{ selected }}
                  onPress={() => toggleQuickAllergy(tag)}
                  style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.96 : 1 }] }]}
                  className={[
                    'flex-row items-center gap-1.5 rounded-pill border px-3 py-1.5',
                    selected ? 'border-brand-dark bg-brand-soft' : 'border-brand-border bg-surface',
                  ].join(' ')}
                >
                  {selected ? (
                    <Check size={12} color={theme.brand.dark} strokeWidth={2.5} />
                  ) : (
                    <Plus size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                  )}
                  <Text
                    className={[
                      'text-[12px]',
                      selected
                        ? 'font-sans-semibold text-brand-dark'
                        : 'font-sans-medium text-ink-muted',
                    ].join(' ')}
                  >
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Input
            multiline
            placeholder={t('elderlyMedical.allergiesPlaceholder')}
            value={allergies}
            onChangeText={setAllergies}
            helperText={t('elderlyMedical.allergiesHelper')}
            rightAccessory={
              allergies.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('elderlyMedical.clearAllergies')}
                  onPress={() => setAllergies('')}
                  hitSlop={8}
                  className="mt-0.5 h-6 w-6 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                >
                  <X size={13} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                </Pressable>
              ) : null
            }
          />
        </Card>

        <NoticeBanner message={t('elderlyMedical.notice')} />
      </View>
    </OnboardingScreenShell>
  );
}
