import type { BadgeTone } from '@/components/ds/variants';
import type { CareAlertPriority, CareAlertType } from '@/database/models/CareAlert';
import { t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';

export type NotificationFilterKey = 'all' | 'unread';

export type NotificationCategory = 'incident' | 'medication' | 'task' | 'general';

export type NotificationPriorityMeta = {
  label: string;
  badgeTone: BadgeTone;
  iconTone: 'danger' | 'warning';
};

export type NotificationTypeMeta = {
  category: NotificationCategory;
  label: string;
};

export type NotificationFilterOption = {
  key: NotificationFilterKey;
  label: string;
  accessibilityLabel: string;
};

export function getNotificationPriorityMeta(
  priority: CareAlertPriority | string,
): NotificationPriorityMeta {
  if (priority === 'CRITICAL') {
    return {
      label: t('notifications:priority.critical'),
      badgeTone: 'danger',
      iconTone: 'danger',
    };
  }
  return {
    label: t('notifications:priority.warning'),
    badgeTone: 'warning',
    iconTone: 'warning',
  };
}

export function getNotificationTypeMeta(type: CareAlertType | string): NotificationTypeMeta {
  switch (type) {
    case 'INCIDENT':
      return { category: 'incident', label: t('notifications:type.incident') };
    case 'DOSE_OMITTED':
      return { category: 'medication', label: t('notifications:type.doseOmitted') };
    case 'DOSE_REFUSED':
      return { category: 'medication', label: t('notifications:type.doseRefused') };
    case 'DOSE_OVERDUE':
      return { category: 'medication', label: t('notifications:type.doseOverdue') };
    case 'TASK_CRITICAL_SKIPPED':
      return { category: 'task', label: t('notifications:type.taskCriticalSkipped') };
    case 'TASK_CRITICAL_INCOMPLETE':
      return { category: 'task', label: t('notifications:type.taskCriticalIncomplete') };
    default:
      return { category: 'general', label: t('notifications:type.general') };
  }
}

export function buildNotificationsSubtitle(totalCount: number, unreadCount: number): string {
  if (totalCount <= 0) {
    return t('notifications:subtitle.empty');
  }
  const countLabel = t('notifications:subtitle.count', { count: totalCount });
  if (unreadCount <= 0) {
    return `${countLabel} · ${t('notifications:subtitle.read', { count: totalCount })}`;
  }
  return `${countLabel} · ${t('notifications:subtitle.unread', { count: unreadCount })}`;
}

export function buildNotificationFilterOptions(
  totalCount: number,
  unreadCount: number,
): NotificationFilterOption[] {
  return [
    {
      key: 'all',
      label: t('notifications:filters.all', { count: totalCount }),
      accessibilityLabel: t('notifications:filters.allA11y', { count: totalCount }),
    },
    {
      key: 'unread',
      label: t('notifications:filters.unread', { count: unreadCount }),
      accessibilityLabel: t('notifications:filters.unreadA11y', { count: unreadCount }),
    },
  ];
}

export function formatNotificationDateTime(value: Date): string {
  return value.toLocaleString(getDateBcp47Tag(), {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatElderlyDisplayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): string | null {
  const full = `${firstName ?? ''} ${lastName ?? ''}`.trim();
  return full.length > 0 ? full : null;
}
