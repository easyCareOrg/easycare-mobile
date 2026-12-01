import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { AppText, Card, SectionHeader } from '@/components/ds';
import type { PantryItem } from '@/database/models';
import { PANTRY_DEFAULT_UNITS } from '@/domain/pantry';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  pending: PantryItem[];
  bought: PantryItem[];
  nameOf: (userId: string | null) => string | null;
  onToggle: (item: PantryItem) => void;
  onEdit: (item: PantryItem) => void;
};

function describeDetail(item: PantryItem, t: TFunction<'pantry'>, language: string): string {
  const parts: string[] = [];
  if (item.quantity !== null) {
    const amount = language.startsWith('en')
      ? String(item.quantity)
      : String(item.quantity).replace('.', ',');
    const key = PANTRY_DEFAULT_UNITS.find((unit) => unit === item.unit);
    const unit = key ? t(`units.${key}`, { count: item.quantity }) : item.unit;
    parts.push(unit ? `${amount} ${unit}` : amount);
  }
  if (item.brand) {
    parts.push(item.brand);
  }
  return parts.join(' · ');
}

function PantryRow({
  item,
  nameOf,
  onToggle,
  onEdit,
}: {
  item: PantryItem;
  nameOf: Props['nameOf'];
  onToggle: Props['onToggle'];
  onEdit: Props['onEdit'];
}) {
  // El modelo de WatermelonDB se muta en el mismo objeto: con el compilador de React la fila
  // no se repintaría al cambiar cantidad, unidad o estado.
  'use no memo';
  const { t, i18n } = useTranslation('pantry');
  const theme = useRoleTheme();
  const detail = describeDetail(item, t, i18n.language);
  const isBought = item.status === 'BOUGHT';
  const author = nameOf(isBought ? item.boughtBy : item.addedBy) ?? t('unknownMember');
  const meta = isBought ? t('boughtBy', { name: author }) : t('addedBy', { name: author });

  return (
    <View className="min-h-[56px] flex-row items-center gap-1">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isBought }}
        accessibilityLabel={
          isBought ? t('markPending', { name: item.name }) : t('markBought', { name: item.name })
        }
        hitSlop={4}
        onPress={() => onToggle(item)}
        className="h-12 w-12 items-center justify-center"
      >
        <View
          className={`h-7 w-7 items-center justify-center rounded-full border-[1.5px] ${
            isBought ? 'border-brand-dark bg-brand-dark' : 'border-brand-border bg-surface'
          }`}
        >
          {isBought ? (
            <Check
              size={iconSizes.sm}
              color={theme.brand.onPrimary}
              strokeWidth={iconStrokes.regular}
            />
          ) : null}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('editA11y', { name: item.name })}
        accessibilityHint={t('edit')}
        onPress={() => onEdit(item)}
        className="min-h-[48px] min-w-0 flex-1 justify-center py-1.5 pr-1 active:opacity-70"
      >
        <Text
          className={`font-sans-semibold text-[15px] leading-[20px] ${
            isBought ? 'text-ink-muted line-through' : 'text-ink'
          }`}
        >
          {item.name}
        </Text>
        {detail ? (
          <Text className="font-sans-medium text-[13px] leading-[18px] text-ink">{detail}</Text>
        ) : null}
        {item.note ? (
          <Text className="font-sans text-[13px] leading-[18px] text-ink-muted">{item.note}</Text>
        ) : null}
        <Text
          className="font-sans-medium text-[12px] leading-[16px]"
          style={{ color: theme.neutral.muted }}
        >
          {meta}
        </Text>
      </Pressable>
    </View>
  );
}

export function PantryList({ pending, bought, nameOf, onToggle, onEdit }: Props) {
  const { t } = useTranslation('pantry');

  return (
    <View className="gap-5">
      <View className="gap-2">
        <SectionHeader title={t('sectionPending')} />
        {pending.length === 0 ? (
          <Card variant="outlined" className="rounded-card p-4">
            <AppText variant="body2" tone="muted">
              {t('emptyPending')}
            </AppText>
          </Card>
        ) : (
          <Card variant="outlined" className="rounded-card px-2 py-1">
            {pending.map((item) => (
              <PantryRow
                key={item.id}
                item={item}
                nameOf={nameOf}
                onToggle={onToggle}
                onEdit={onEdit}
              />
            ))}
          </Card>
        )}
      </View>

      {bought.length > 0 ? (
        <View className="gap-2">
          <SectionHeader title={t('sectionBought')} />
          <Card variant="outlined" className="rounded-card px-2 py-1">
            {bought.map((item) => (
              <PantryRow
                key={item.id}
                item={item}
                nameOf={nameOf}
                onToggle={onToggle}
                onEdit={onEdit}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );
}
