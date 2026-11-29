import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Input, NoticeBanner } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { PantryItem } from '@/database/models';
import {
  addPantryItem,
  increasePantryItemQuantity,
  updatePantryItem,
} from '@/database/repositories/pantryItems';
import {
  PANTRY_BRAND_MAX,
  PANTRY_DEFAULT_UNITS,
  PANTRY_NAME_MAX,
  PANTRY_NOTE_MAX,
  PANTRY_UNIT_MAX,
  cleanPantryBrand,
  cleanPantryName,
  cleanPantryNote,
  cleanPantryQuantity,
  cleanPantryUnit,
  type IncreaseDecision,
} from '@/domain/pantry';
import { iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  elderlyId: string;
  userId: string;
  /** null al crear. */
  item: PantryItem | null;
  onClose: () => void;
  onDelete: (item: PantryItem) => void;
  onReactivated: (name: string) => void;
};

const QUICK_ADD = ['diapers', 'gauze', 'cream', 'wipes'] as const;

type DefaultUnit = (typeof PANTRY_DEFAULT_UNITS)[number];

function asDefaultUnit(value: string | null): DefaultUnit | null {
  return PANTRY_DEFAULT_UNITS.find((key) => key === value) ?? null;
}

type DuplicateState = { existingId: string; decision: IncreaseDecision };

export function PantryItemSheet({
  elderlyId,
  userId,
  item,
  onClose,
  onDelete,
  onReactivated,
}: Props) {
  const { t } = useTranslation(['pantry', 'common']);
  const theme = useRoleTheme();
  const isEditing = item !== null;
  const initialUnitKey = asDefaultUnit(item?.unit ?? null);
  const [name, setName] = useState(item?.name ?? '');
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1));
  // Las unidades por defecto se guardan como clave para que cada móvil las traduzca.
  const [unitKey, setUnitKey] = useState<DefaultUnit | null>(initialUnitKey);
  const [unitText, setUnitText] = useState(initialUnitKey ? '' : (item?.unit ?? ''));
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [touched, setTouched] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<DuplicateState | null>(null);

  const cleanName = cleanPantryName(name);
  const cleanQuantity = cleanPantryQuantity(quantity);
  const unitValue = unitKey ?? unitText;
  const cleanUnit = cleanPantryUnit(unitValue);
  const cleanBrand = cleanPantryBrand(brand);
  const noteTooLong = (cleanPantryNote(note)?.length ?? 0) > PANTRY_NOTE_MAX;
  const pluralCount = cleanQuantity.ok ? cleanQuantity.value : 1;
  const unitDisplay = unitKey ? t(`units.${unitKey}`, { count: pluralCount }) : unitText;

  let nameError: string | null = null;
  if (!cleanName.ok) {
    if (cleanName.reason === 'tooLong') {
      nameError = t('nameTooLong', { max: PANTRY_NAME_MAX });
    } else if (touched) {
      nameError = t('nameRequired');
    }
  }
  let quantityError: string | null = null;
  if (!cleanQuantity.ok) {
    if (cleanQuantity.reason === 'invalid') {
      quantityError = t('quantityInvalid');
    } else if (touched) {
      quantityError = t('quantityRequired');
    }
  }
  const unitError = cleanUnit.ok ? null : t('unitTooLong', { max: PANTRY_UNIT_MAX });
  const brandError = cleanBrand.ok ? null : t('brandTooLong', { max: PANTRY_BRAND_MAX });
  const noteError = noteTooLong ? t('noteTooLong', { max: PANTRY_NOTE_MAX }) : null;
  const canSave =
    cleanName.ok && cleanQuantity.ok && cleanUnit.ok && cleanBrand.ok && !noteTooLong && !isSaving;

  function clearFeedback() {
    setSaveError(null);
    setDuplicate(null);
  }

  function changeName(value: string) {
    setName(value);
    clearFeedback();
  }

  function changeQuantity(value: string) {
    setQuantity(value);
    clearFeedback();
  }

  function changeUnitText(value: string) {
    setUnitKey(null);
    setUnitText(value);
    clearFeedback();
  }

  function pickUnit(key: DefaultUnit) {
    setUnitKey(key);
    setUnitText('');
    clearFeedback();
  }

  async function increase() {
    if (!duplicate || !cleanQuantity.ok) {
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    try {
      // Se suma lo escrito en el formulario: decision.quantity ya es el total y se contaría dos veces.
      await increasePantryItemQuantity(duplicate.existingId, cleanQuantity.value);
      onClose();
    } catch {
      setSaveError(t('saveError'));
    } finally {
      setIsSaving(false);
    }
  }

  async function save() {
    setTouched(true);
    if (!canSave || !cleanName.ok) {
      return;
    }
    setIsSaving(true);
    clearFeedback();
    try {
      const form = { name, quantity, unit: unitValue, brand, note };
      if (item) {
        await updatePantryItem(item.id, form);
        onClose();
        return;
      }
      const result = await addPantryItem({ ...form, elderlyId, addedById: userId });
      if (result.kind === 'duplicate') {
        setDuplicate({ existingId: result.existingId, decision: result.decision });
      } else if (result.kind === 'reactivated') {
        onReactivated(cleanName.value);
        onClose();
      } else if (result.kind === 'created') {
        onClose();
      } else {
        setSaveError(t('saveError'));
      }
    } catch (error) {
      console.warn('[pantry] No se pudo guardar el producto', error);
      setSaveError(t('saveError'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      keyboardAvoiding
      sheetStyle={{ paddingTop: 12, maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="mb-3 flex-row items-center justify-between gap-3">
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header" className="flex-1">
          {isEditing ? t('editTitle') : t('addTitle')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          disabled={isSaving}
          onPress={onClose}
          hitSlop={6}
          className="h-12 w-12 shrink-0 items-center justify-center rounded-full active:opacity-75"
        >
          <X color={theme.neutral.ink} size={20} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-4"
      >
        <Input
          label={t('nameLabel')}
          value={name}
          editable={!isSaving}
          onChangeText={changeName}
          onBlur={() => setTouched(true)}
          placeholder={t('namePlaceholder')}
          error={nameError}
          autoFocus={!isEditing}
          returnKeyType="next"
        />

        {!isEditing ? (
          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">{t('quickAdd.title')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {QUICK_ADD.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  disabled={isSaving}
                  onPress={() => changeName(t(`quickAdd.${key}`))}
                  className="min-h-[48px] justify-center rounded-pill border-[1.5px] border-brand-border bg-surface px-4 active:bg-brand-soft/40"
                >
                  <Text className="font-sans-semibold text-[14px] text-brand-dark">
                    {t(`quickAdd.${key}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View className="flex-row items-start gap-3">
          {/* El Input ya lleva w-full: el ancho se fija en el contenedor para que no compitan. */}
          <View className="w-28">
            <Input
              label={t('quantityLabel')}
              value={quantity}
              editable={!isSaving}
              onChangeText={changeQuantity}
              onBlur={() => setTouched(true)}
              error={quantityError}
              keyboardType="decimal-pad"
              returnKeyType="next"
            />
          </View>
          <View className="min-w-0 flex-1">
            <Input
              label={t('unitLabel')}
              value={unitDisplay}
              editable={!isSaving}
              onChangeText={changeUnitText}
              placeholder={t('unitPlaceholder')}
              error={unitError}
              returnKeyType="next"
            />
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="font-sans-medium text-[13px] text-ink">{t('unitSuggestions')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {PANTRY_DEFAULT_UNITS.map((key) => {
              const selected = unitKey === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={isSaving}
                  onPress={() => pickUnit(key)}
                  className={`min-h-[48px] justify-center rounded-pill border-[1.5px] px-4 active:bg-brand-soft/40 ${
                    selected
                      ? 'border-brand-dark bg-brand-soft/40'
                      : 'border-brand-border bg-surface'
                  }`}
                >
                  <Text className="font-sans-semibold text-[14px] text-brand-dark">
                    {t(`units.${key}`, { count: pluralCount })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label={t('brandLabel')}
          value={brand}
          editable={!isSaving}
          onChangeText={(value) => {
            setBrand(value);
            clearFeedback();
          }}
          placeholder={t('brandPlaceholder')}
          error={brandError}
          returnKeyType="next"
        />

        <Input
          label={t('noteLabel')}
          value={note}
          editable={!isSaving}
          onChangeText={setNote}
          placeholder={t('notePlaceholder')}
          error={noteError}
          multiline
        />
      </ScrollView>

      <View className="mt-2 gap-2 border-t border-brand-border/40 pt-3">
        {/* Los avisos van junto al botón y no al final del formulario, donde quedaban fuera de pantalla. */}
        {duplicate ? (
          <View accessibilityLiveRegion="polite" className="gap-2">
            {duplicate.decision.kind === 'edit' ? (
              <NoticeBanner
                message={
                  duplicate.decision.reason === 'overMax'
                    ? t('duplicateOverMax')
                    : t('duplicateOtherUnit')
                }
              />
            ) : (
              <>
                <NoticeBanner message={t('duplicateIncrease')} />
                <Button
                  label={t('increaseAction')}
                  variant="primary"
                  size="md"
                  disabled={isSaving}
                  onPress={() => void increase()}
                />
                <Button
                  label={t('common:actions.cancel')}
                  variant="outline"
                  size="md"
                  disabled={isSaving}
                  onPress={() => setDuplicate(null)}
                />
              </>
            )}
          </View>
        ) : null}

        {saveError ? (
          <View
            accessibilityRole="alert"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {saveError}
            </AppText>
          </View>
        ) : null}

        <Button
          label={isSaving ? t('common:status.saving') : t('save')}
          accessibilityLabel={t('save')}
          variant="primary"
          size="md"
          disabled={!canSave}
          onPress={() => void save()}
        />
        {item ? (
          <Button
            label={t('delete')}
            accessibilityLabel={t('deleteA11y', { name: item.name })}
            variant="danger"
            size="md"
            disabled={isSaving}
            onPress={() => onDelete(item)}
          />
        ) : null}
      </View>
    </BottomSheetModal>
  );
}
