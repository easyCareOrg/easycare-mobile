import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AlertCircle, RefreshCw, Wifi, WifiOff, X } from 'lucide-react-native';
import { vars } from 'nativewind';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { useColdStartStatus } from '@/hooks/useColdStartStatus';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { useSyncStatus } from '@/sync/SyncProvider';
import { getSyncPresentation, type SyncBadgeKind } from '@/sync/statusPresentation';
import { iconStrokes, useRoleTheme } from '@/theme';

function SyncStatusIcon({ kind, color }: { kind: SyncBadgeKind; color: string }) {
  switch (kind) {
    case 'offline':
    case 'unavailable':
      return <WifiOff size={18} color={color} strokeWidth={iconStrokes.regular} />;
    case 'error':
      return <AlertCircle size={18} color={color} strokeWidth={iconStrokes.regular} />;
    default:
      return <Wifi size={18} color={color} strokeWidth={iconStrokes.regular} />;
  }
}

/** `variant` se conserva por compatibilidad; el badge es siempre solo icono circular. */
export function SyncStatusBadge(_props?: { variant?: 'full' | 'compact' }) {
  const theme = useRoleTheme();
  const { t } = useTranslation('common');
  const cssVarsStyle = useMemo(() => vars(theme.cssVariables), [theme]);
  const state = useSyncStatus();
  const coldStart = useColdStartStatus();
  const presentation = getSyncPresentation(state);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const badgeColors = (() => {
    switch (presentation.kind) {
      case 'offline':
      case 'unavailable':
        return { color: theme.status.danger, backgroundColor: theme.status.dangerSoft };
      case 'pending':
      case 'error':
        return { color: theme.neutral.ink, backgroundColor: theme.accent.yellowSoft };
      case 'checking':
        return { color: theme.neutral.muted, backgroundColor: theme.neutral.cardGray };
      case 'syncing':
      case 'connected':
      default:
        return { color: theme.brand.dark, backgroundColor: theme.brand.soft };
    }
  })();

  const spinning = presentation.kind === 'checking' || presentation.kind === 'syncing';
  const wakingServer = coldStart.isWakingUp && spinning;
  const badgeLabel = wakingServer ? t('sync.badge.wakingUp') : presentation.label;
  const serverLabel = wakingServer
    ? t('sync.server.wakingUp', { seconds: coldStart.elapsedSeconds })
    : presentation.serverLabel;
  const showCount =
    state.pendingCount !== null &&
    state.pendingCount > 0 &&
    (presentation.kind === 'pending' ||
      presentation.kind === 'offline' ||
      presentation.kind === 'unavailable' ||
      presentation.kind === 'error');

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('sync.a11y.badgeLabel', {
          status: badgeLabel,
          pending: presentation.pendingLabel,
        })}
        accessibilityHint={t('sync.a11y.badgeHint')}
        accessibilityState={{ expanded: detailsOpen }}
        accessibilityLiveRegion="polite"
        hitSlop={6}
        onPress={() => setDetailsOpen(true)}
        className="relative h-8 w-8 items-center justify-center rounded-full active:opacity-80"
        style={{ backgroundColor: badgeColors.backgroundColor }}
      >
        {spinning ? (
          <ActivityIndicator size="small" color={badgeColors.color} />
        ) : (
          <SyncStatusIcon kind={presentation.kind} color={badgeColors.color} />
        )}
        {showCount ? (
          <View className="absolute -right-1 -top-1 min-w-4 items-center justify-center rounded-full bg-red-600 px-1">
            <Text className="font-sans-bold text-[10px] leading-4 text-white">
              {state.pendingCount !== null && state.pendingCount > 99 ? '99+' : state.pendingCount}
            </Text>
          </View>
        ) : null}
      </Pressable>

      <BottomSheetModal
        visible={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        dismissLabel={t('sync.details.close')}
        maxHeight="85%"
        keyboardAvoiding={false}
        sheetStyle={{ paddingTop: 14 }}
      >
        <View
          style={cssVarsStyle}
          accessibilityViewIsModal
          onAccessibilityEscape={() => setDetailsOpen(false)}
        >
          <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

          <View className="flex-row items-center gap-2 border-b border-brand-border/40 pb-3">
            <AppText variant="subtitle" tone="ink" accessibilityRole="header" className="flex-1">
              {t('sync.details.title')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('sync.details.close')}
              className="h-11 w-11 items-center justify-center rounded-full bg-card-gray active:opacity-75"
              style={{ minHeight: 44, minWidth: 44 }}
              onPress={() => setDetailsOpen(false)}
            >
              <X size={20} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
            </Pressable>
          </View>

          <ScrollView
            className="mt-4"
            contentContainerClassName="gap-4 pb-1"
            style={{ flexGrow: 0 }}
            showsVerticalScrollIndicator={false}
          >
            <ColdStartNotice />
            <Detail label={t('sync.details.device')} value={presentation.deviceLabel} />
            <Detail label={t('sync.details.server')} value={serverLabel} />
            <Detail label={t('sync.details.sync')} value={presentation.phaseLabel} />
            <Detail label={t('sync.details.localData')} value={presentation.pendingLabel} />
            <Detail
              label={t('sync.details.lastSync')}
              value={
                state.lastSyncedAt === null
                  ? t('sync.details.neverSynced')
                  : new Date(state.lastSyncedAt).toLocaleString(getDateBcp47Tag(), {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: false,
                    })
              }
            />
            {state.error && (
              <Text
                className="rounded-compact bg-accent-yellow-soft p-3 font-sans text-sm text-ink"
                accessibilityLiveRegion="polite"
              >
                {state.error}
              </Text>
            )}
            <Button
              variant="primary"
              size="md"
              fullWidth
              loading={state.status === 'syncing'}
              disabled={state.status === 'syncing'}
              label={
                state.status === 'syncing' ? t('sync.details.syncingButton') : t('actions.retry')
              }
              leftIcon={
                <RefreshCw
                  color={theme.brand.onPrimary}
                  size={18}
                  strokeWidth={iconStrokes.regular}
                />
              }
              onPress={() => void state.retry()}
            />
          </ScrollView>
        </View>
      </BottomSheetModal>
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="font-sans-medium text-xs text-ink-muted">{label}</Text>
      <Text className="font-sans text-base text-ink">{value}</Text>
    </View>
  );
}
