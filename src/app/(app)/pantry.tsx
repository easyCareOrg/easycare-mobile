import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  NoticeBanner,
} from '@/components/ds';
import { PantryItemSheet } from '@/components/screens/pantry/PantryItemSheet';
import { PantryList } from '@/components/screens/pantry/PantryList';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import type { PantryItem } from '@/database/models';
import {
  clearBoughtPantryItems,
  deletePantryItem,
  setPantryItemBought,
} from '@/database/repositories/pantryItems';
import { usePantryItems } from '@/hooks/usePantryItems';
import { iconStrokes, useRoleTheme } from '@/theme';

type SheetState = { item: PantryItem | null } | null;

export default function PantryRoute() {
  const { t } = useTranslation(['pantry', 'common']);
  const router = useRouter();
  const theme = useRoleTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { activeElderlyId, canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const { items, isLoading: itemsLoading, nameOf } = usePantryItems(activeElderlyId);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { pending, bought } = useMemo(
    () => ({
      pending: items.filter((item) => item.status === 'PENDING'),
      bought: items.filter((item) => item.status === 'BOUGHT'),
    }),
    [items],
  );

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  function toggle(item: PantryItem) {
    if (!user) {
      return;
    }
    setNotice(null);
    setPantryItemBought(item.id, user.userId, item.status === 'PENDING').catch(() =>
      setNotice(t('actionError')),
    );
  }

  function confirmDelete(item: PantryItem) {
    Alert.alert(t('confirmDelete', { name: item.name }), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          setSheet(null);
          deletePantryItem(item.id).catch(() => setNotice(t('actionError')));
        },
      },
    ]);
  }

  function confirmClear() {
    if (!activeElderlyId) {
      return;
    }
    const elderlyId = activeElderlyId;
    Alert.alert(t('confirmClear'), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('clearBought'),
        style: 'destructive',
        onPress: () => {
          clearBoughtPantryItems(elderlyId).catch(() => setNotice(t('actionError')));
        },
      },
    ]);
  }

  const hasAccess = canCoordinate || canCaregive;
  const loading = isLoading || (activeElderlyId !== null && itemsLoading);

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-3"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.back')}
            hitSlop={8}
            onPress={goBack}
            className="min-h-[48px] flex-row items-center gap-1.5 self-start rounded-pill pr-3 active:opacity-70"
          >
            <ArrowLeft size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="font-sans-semibold text-[14px] leading-[18px] text-brand-dark">
              {t('common:actions.back')}
            </Text>
          </Pressable>

          <View className="gap-1">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('title')}
            </AppText>
            <Text className="font-sans-medium text-[13px] leading-[18px] text-ink-muted">
              {t('subtitle')}
            </Text>
          </View>

          {hasAccess && activeElderlyId ? (
            <View className="flex-row flex-wrap gap-2">
              <Badge label={t('pendingCount', { count: pending.length })} tone="brand" />
              <Badge label={t('boughtCount', { count: bought.length })} tone="neutral" />
            </View>
          ) : null}
        </View>

        {loading ? (
          <View className="items-center gap-2.5 py-8">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[14px] text-ink-muted">{t('loading')}</Text>
          </View>
        ) : !hasAccess || !activeElderlyId || !user ? (
          <Card variant="outlined" className="rounded-card p-5">
            <AppText variant="body2" tone="muted">
              {t('noElderly')}
            </AppText>
          </Card>
        ) : (
          <>
            {notice ? (
              <View accessibilityLiveRegion="polite">
                <NoticeBanner message={notice} />
              </View>
            ) : null}

            <Button
              label={t('add')}
              variant="primary"
              size="md"
              leftIcon={
                <Plus size={18} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => setSheet({ item: null })}
            />

            <PantryList
              pending={pending}
              bought={bought}
              nameOf={nameOf}
              onToggle={toggle}
              onEdit={(item) => setSheet({ item })}
            />

            {bought.length > 0 ? (
              <Button label={t('clearBought')} variant="outline" size="md" onPress={confirmClear} />
            ) : null}
          </>
        )}
      </ScrollView>

      {sheet && activeElderlyId && user ? (
        <PantryItemSheet
          key={sheet.item?.id ?? 'new'}
          elderlyId={activeElderlyId}
          userId={user.userId}
          item={sheet.item}
          onClose={() => setSheet(null)}
          onDelete={confirmDelete}
          onReactivated={(name) => setNotice(t('reactivated', { name }))}
        />
      ) : null}
    </View>
  );
}
