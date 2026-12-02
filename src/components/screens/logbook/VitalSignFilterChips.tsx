import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { buildVitalFilterKey } from '@/domain/customVitals';
import { getVitalSignDisplayLabel } from '@/domain/logbook';
import { iconStrokes, useRoleTheme } from '@/theme';
import { VITAL_SIGN_TYPES, type CustomVitalTypeOption } from './types';

interface VitalSignFilterChipsProps {
  selectedTypes: string[];
  onToggleType: (type: string) => void;
  onSelectAll: () => void;
  customVitalTypes?: readonly CustomVitalTypeOption[];
}

export default function VitalSignFilterChips({
  selectedTypes,
  onToggleType,
  onSelectAll,
  customVitalTypes = [],
}: VitalSignFilterChipsProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const isAllSelected = selectedTypes.length === 0;

  return (
    <View className="w-full flex-row flex-wrap items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('filterChips.allA11y')}
        accessibilityState={{ selected: isAllSelected }}
        onPress={onSelectAll}
        className={[
          'min-h-[34px] grow flex-row items-center justify-center gap-1.5 rounded-pill border px-3 py-1.5 active:opacity-80',
          isAllSelected ? 'border-brand-dark bg-brand-dark' : 'border-brand-border bg-surface',
        ].join(' ')}
      >
        {isAllSelected ? (
          <Check size={12} color={theme.brand.onPrimary} strokeWidth={iconStrokes.active} />
        ) : null}
        <Text
          numberOfLines={1}
          className={[
            'text-[12px] leading-[16px]',
            isAllSelected ? 'font-sans-semibold text-white' : 'font-sans-medium text-ink',
          ].join(' ')}
        >
          {t('filterChips.all')}
        </Text>
      </Pressable>

      {VITAL_SIGN_TYPES.map((typeDef) => {
        const isSelected = selectedTypes.includes(typeDef.key);
        const label = getVitalSignDisplayLabel(typeDef.key, typeDef.label);

        return (
          <Pressable
            key={typeDef.key}
            accessibilityRole="button"
            accessibilityLabel={t('filterChips.filterByA11y', { label })}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onToggleType(typeDef.key)}
            className={[
              'min-h-[34px] grow flex-row items-center justify-center gap-1.5 rounded-pill border px-3 py-1.5 active:opacity-80',
              isSelected ? 'border-brand-dark bg-brand-dark' : 'border-brand-border bg-surface',
            ].join(' ')}
          >
            {isSelected ? (
              <Check size={12} color={theme.brand.onPrimary} strokeWidth={iconStrokes.active} />
            ) : null}
            <Text
              numberOfLines={1}
              className={[
                'text-[12px] leading-[16px]',
                isSelected ? 'font-sans-semibold text-white' : 'font-sans-medium text-ink',
              ].join(' ')}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}

      {customVitalTypes.map((custom) => {
        const filterKey = buildVitalFilterKey('CUSTOM', custom.id);
        const isSelected = selectedTypes.includes(filterKey);

        return (
          <Pressable
            key={filterKey}
            accessibilityRole="button"
            accessibilityLabel={t('filterChips.customFilterByA11y', { label: custom.name })}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onToggleType(filterKey)}
            className={[
              'min-h-[34px] grow flex-row items-center justify-center gap-1.5 rounded-pill border px-3 py-1.5 active:opacity-80',
              isSelected ? 'border-brand-dark bg-brand-dark' : 'border-brand-border bg-surface',
            ].join(' ')}
          >
            {isSelected ? (
              <Check size={12} color={theme.brand.onPrimary} strokeWidth={iconStrokes.active} />
            ) : null}
            <Text
              numberOfLines={1}
              className={[
                'text-[12px] leading-[16px]',
                isSelected ? 'font-sans-semibold text-white' : 'font-sans-medium text-ink',
              ].join(' ')}
            >
              {custom.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
