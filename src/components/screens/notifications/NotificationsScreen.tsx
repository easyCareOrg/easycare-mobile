import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck, WifiOff } from 'lucide-react-native';
import {
  AppText,
  Button,
  Card,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  SegmentedControl,
} from '@/components/ds';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { setAlertRead, setAlertsRead } from '@/database/repositories/alertReadStates';
import {
  buildNotificationFilterOptions,
  buildNotificationsSubtitle,
  formatElderlyDisplayName,
  type NotificationFilterKey,
} from '@/domain/notifications';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareAlerts } from '@/hooks/useCareAlerts';
import { useSyncStatus } from '@/sync/SyncProvider';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { AlertCard } from './AlertCard';

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation('notifications');
  const { alertId } = useLocalSearchParams<{ alertId?: string }>();
  const deepLinkAlertId = typeof alertId === 'string' && alertId.length > 0 ? alertId : null;

  const { canCoordinate, isLoading: permissionsLoading } = useCurrentElderlyPermissions();
  const { elderlies } = useAvailableElderlies();
  const { items, isLoading, hasScope } = useCareAlerts();
  const sync = useSyncStatus();

  const [expandedId, setExpandedId] = useState<string | null>(deepLinkAlertId);
  const [filter, setFilter] = useState<NotificationFilterKey>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [prevDeepLinkAlertId, setPrevDeepLinkAlertId] = useState(deepLinkAlertId);

  // Redirect caregivers without coordination role back to Home when focused on this screen.
  useFocusEffect(
    useCallback(() => {
      if (!permissionsLoading && !canCoordinate) {
        router.replace('/' as Href);
      }
    }, [permissionsLoading, canCoordinate, router]),
  );

  // Adjust local UI when the deep-link param changes (avoid setState-in-effect).
  if (deepLinkAlertId !== prevDeepLinkAlertId) {
    setPrevDeepLinkAlertId(deepLinkAlertId);
    if (deepLinkAlertId) {
      setExpandedId(deepLinkAlertId);
      setFilter('all');
    }
  }

  useEffect(() => {
    if (!deepLinkAlertId || permissionsLoading || !canCoordinate) {
      return;
    }
    void setAlertRead(deepLinkAlertId, true);
  }, [deepLinkAlertId, permissionsLoading, canCoordinate]);

  const unreadItems = useMemo(() => items.filter((item) => !item.isRead), [items]);
  const unreadCount = unreadItems.length;
  const visibleItems = useMemo(
    () => (filter === 'unread' ? unreadItems : items),
    [filter, items, unreadItems],
  );

  const elderlyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const elderly of elderlies) {
      const displayName = formatElderlyDisplayName(elderly.firstName, elderly.lastName);
      if (displayName) {
        map.set(elderly.id, displayName);
      }
    }
    return map;
  }, [elderlies]);

  const showElderlyBadge = elderlies.length > 1;

  const subtitle = useMemo(
    () => buildNotificationsSubtitle(items.length, unreadCount),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, unreadCount, i18n.language],
  );

  const filterOptions = useMemo(
    () => buildNotificationFilterOptions(items.length, unreadCount),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, unreadCount, i18n.language],
  );

  const markAllRead = useCallback(async () => {
    if (unreadItems.length === 0 || markingAll) {
      return;
    }
    setMarkingAll(true);
    try {
      await setAlertsRead(
        unreadItems.map((item) => item.alert.id),
        true,
      );
    } finally {
      setMarkingAll(false);
    }
  }, [markingAll, unreadItems]);

  const noDataYet = !hasScope || (sync.lastSyncedAt == null && items.length === 0);

  if (permissionsLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-2.5 bg-surface px-5">
        <ActivityIndicator color={theme.brand.primary} />
        <Text className="font-sans text-[13px] text-ink-muted">{t('screen.loading')}</Text>
      </View>
    );
  }

  if (!canCoordinate) {
    return <View className="flex-1 bg-surface" />;
  }

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-5 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        {/* Header */}
        <View className="flex-row flex-wrap items-end justify-between gap-3">
          <View className="min-w-[180px] flex-1 gap-1">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('screen.title')}
            </AppText>
            <Text className="font-sans-medium text-[12px] leading-[16px] text-ink-muted">
              {subtitle}
            </Text>
          </View>

          {unreadCount > 0 ? (
            <Button
              label={t('screen.markAll')}
              accessibilityLabel={t('screen.markAllA11y')}
              variant="brand"
              size="sm"
              loading={markingAll}
              leftIcon={
                <CheckCheck size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={() => {
                void markAllRead();
              }}
            />
          ) : null}
        </View>

        {/* Filter segmented control */}
        {items.length > 0 ? (
          <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} />
        ) : null}

        {/* Content states */}
        {isLoading ? (
          <View className="items-center gap-2.5 py-10">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[13px] text-ink-muted">{t('screen.loading')}</Text>
          </View>
        ) : noDataYet ? (
          <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
            <IconBadge
              size={52}
              tone="warning"
              icon={
                <WifiOff
                  size={iconSizes.md}
                  color={theme.neutral.ink}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
            <AppText variant="subtitle" tone="brandDark" className="text-center">
              {t('screen.noData.title')}
            </AppText>
            <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('screen.noData.description')}
            </Text>
          </Card>
        ) : items.length === 0 ? (
          <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
            <IconBadge
              size={52}
              tone="brand"
              icon={
                <Bell
                  size={iconSizes.md}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
            <AppText variant="subtitle" tone="brandDark" className="text-center">
              {t('screen.empty.title')}
            </AppText>
            <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('screen.empty.description')}
            </Text>
          </Card>
        ) : visibleItems.length === 0 ? (
          <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
            <IconBadge
              size={52}
              tone="brand"
              icon={
                <CheckCheck
                  size={iconSizes.md}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
            <AppText variant="subtitle" tone="brandDark" className="text-center">
              {t('screen.allCaughtUp.title')}
            </AppText>
            <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('screen.allCaughtUp.description')}
            </Text>
            <Button
              label={t('screen.allCaughtUp.seeAll')}
              variant="brand"
              size="sm"
              className="mt-1 self-center"
              onPress={() => setFilter('all')}
            />
          </Card>
        ) : (
          <View className="gap-3">
            {visibleItems.map(({ alert, isRead }) => {
              const expanded = expandedId === alert.id;

              const handleToggleExpand = () => {
                setExpandedId(expanded ? null : alert.id);
                if (!isRead) {
                  void setAlertRead(alert.id, true);
                }
              };

              const handleToggleRead = () => {
                void setAlertRead(alert.id, !isRead).catch((err) => {
                  console.warn('[notifications] Failed to toggle read state', alert.id, err);
                });
              };

              return (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  isRead={isRead}
                  expanded={expanded}
                  elderlyName={
                    showElderlyBadge ? (elderlyNameById.get(alert.elderlyId) ?? null) : null
                  }
                  onToggleExpand={handleToggleExpand}
                  onToggleRead={handleToggleRead}
                />
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
