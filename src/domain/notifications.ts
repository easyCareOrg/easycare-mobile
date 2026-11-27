import type { BadgeTone } from '@/components/ds/variants';
import type { CareAlertPriority, CareAlertType } from '@/database/models/CareAlert';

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
      label: 'Crítica',
      badgeTone: 'danger',
      iconTone: 'danger',
    };
  }
  return {
    label: 'Advertencia',
    badgeTone: 'warning',
    iconTone: 'warning',
  };
}

export function getNotificationTypeMeta(type: CareAlertType | string): NotificationTypeMeta {
  switch (type) {
    case 'INCIDENT':
      return { category: 'incident', label: 'Incidencia' };
    case 'DOSE_OMITTED':
      return { category: 'medication', label: 'Dosis omitida' };
    case 'DOSE_REFUSED':
      return { category: 'medication', label: 'Dosis rechazada' };
    case 'DOSE_OVERDUE':
      return { category: 'medication', label: 'Dosis sin confirmar' };
    case 'TASK_CRITICAL_SKIPPED':
      return { category: 'task', label: 'Tarea crítica saltada' };
    case 'TASK_CRITICAL_INCOMPLETE':
      return { category: 'task', label: 'Tarea crítica incompleta' };
    default:
      return { category: 'general', label: 'Alerta' };
  }
}

export function buildNotificationsSubtitle(totalCount: number, unreadCount: number): string {
  if (totalCount <= 0) {
    return 'Supervisión por excepción';
  }
  const countLabel = totalCount === 1 ? '1 notificación' : `${totalCount} notificaciones`;
  if (unreadCount <= 0) {
    return `${countLabel} · ${totalCount === 1 ? 'Leída' : 'Todas leídas'}`;
  }
  return `${countLabel} · ${unreadCount} sin leer`;
}

export function buildNotificationFilterOptions(
  totalCount: number,
  unreadCount: number,
): NotificationFilterOption[] {
  return [
    {
      key: 'all',
      label: `Todas (${totalCount})`,
      accessibilityLabel: `Todas las notificaciones (${totalCount})`,
    },
    {
      key: 'unread',
      label: `No leídas (${unreadCount})`,
      accessibilityLabel: `Notificaciones sin leer (${unreadCount})`,
    },
  ];
}

export function formatNotificationDateTime(value: Date): string {
  return value.toLocaleString('es-ES', {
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
