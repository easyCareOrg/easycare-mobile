import { t } from '@/i18n/core';
import type { SyncSnapshot } from './SyncManager';

export type SyncBadgeKind =
  'connected' | 'offline' | 'unavailable' | 'pending' | 'syncing' | 'checking' | 'error';

export function getSyncPresentation(snapshot: SyncSnapshot) {
  const { connection, status, pendingCount, lastSyncedAt } = snapshot;
  let kind: SyncBadgeKind = 'checking';
  let label = t('common:sync.badge.checking');
  if (status === 'error' && pendingCount === null) {
    kind = 'error';
    label = t('common:sync.badge.review');
  } else if (connection === 'offline') {
    kind = 'offline';
    label = t('common:sync.badge.offline');
  } else if (connection === 'unavailable') {
    kind = 'unavailable';
    label = t('common:sync.badge.noServer');
  } else if (status === 'error') {
    kind = 'error';
    label = t('common:sync.badge.review');
  } else if (status === 'syncing' && connection === 'online') {
    kind = 'syncing';
    label = t('common:sync.badge.syncing');
  } else if (
    connection === 'online' &&
    status === 'synced' &&
    pendingCount === 0 &&
    lastSyncedAt !== null
  ) {
    kind = 'connected';
    label = t('common:sync.badge.online');
  } else if (connection === 'online' && pendingCount !== null && pendingCount > 0) {
    kind = 'pending';
    label = t('common:sync.badge.pending', { count: pendingCount });
  }

  const pendingLabel =
    pendingCount === null
      ? t('common:sync.pending.checking')
      : pendingCount === 0
        ? t('common:sync.pending.none')
        : t('common:sync.pending.some', { count: pendingCount });

  return {
    kind,
    label,
    pendingLabel,
    pendingCount,
    deviceLabel:
      connection === 'offline'
        ? t('common:sync.device.offline')
        : connection === 'checking'
          ? t('common:sync.device.checking')
          : t('common:sync.device.connected'),
    serverLabel:
      connection === 'online'
        ? t('common:sync.server.available')
        : connection === 'unavailable'
          ? t('common:sync.server.unavailable')
          : connection === 'offline'
            ? t('common:sync.server.offline')
            : t('common:sync.server.checking'),
    phaseLabel:
      status === 'error'
        ? t('common:sync.phase.needsReview')
        : status === 'syncing'
          ? t('common:sync.phase.syncing')
          : pendingCount !== null && pendingCount > 0
            ? t('common:sync.phase.pending')
            : status === 'synced' && pendingCount === 0 && lastSyncedAt !== null
              ? t('common:sync.phase.synced')
              : t('common:sync.phase.waiting'),
  };
}
