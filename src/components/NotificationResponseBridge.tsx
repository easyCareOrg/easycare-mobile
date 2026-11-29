import { useEffect, useRef } from 'react';
import { useRouter, type Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { useI18n } from '@/i18n';
import { ELDERLY_HOME_HREF } from '@/navigation/routes';
import { ensureNotificationChannels } from '@/services/pushNotifications';

function routeFromData(
  data: Record<string, unknown> | undefined,
  options: { isElderlyProfile: boolean },
): Href | null {
  if (!data) {
    return null;
  }
  // Adult-mayor shell: never open operational screens from notification payloads.
  if (options.isElderlyProfile) {
    return ELDERLY_HOME_HREF;
  }
  if (data.type === 'FAMILY_CHAT') {
    const elderlyId =
      typeof data.elderlyId === 'string' && data.elderlyId.length > 0 ? data.elderlyId : null;
    return elderlyId
      ? (`/family-chat?elderlyId=${encodeURIComponent(elderlyId)}` as Href)
      : ('/family-chat' as Href);
  }
  if (typeof data.alertId === 'string' && data.alertId.length > 0) {
    return `/notifications?alertId=${encodeURIComponent(data.alertId)}` as Href;
  }
  if (typeof data.url === 'string' && data.url.startsWith('easycare://')) {
    const parsed = Linking.parse(data.url);
    const path = parsed.path ? `/${parsed.path}` : '/';
    const query = parsed.queryParams
      ? `?${Object.entries(parsed.queryParams)
          .map(([key, value]) => `${key}=${encodeURIComponent(String(value ?? ''))}`)
          .join('&')}`
      : '';
    return `${path}${query}` as Href;
  }
  if (typeof data.doseKey === 'string') {
    return `/medication?doseKey=${encodeURIComponent(data.doseKey)}` as Href;
  }
  if (typeof data.taskId === 'string') {
    return `/activities?taskId=${encodeURIComponent(data.taskId)}` as Href;
  }
  return null;
}

/** Opens the right micro-task or inbox when the user taps a local/remote notification. */
export function NotificationResponseBridge() {
  const router = useRouter();
  const { user } = useAuth();
  const { isReady: i18nReady, language } = useI18n();
  const elderlyContext = useOptionalActiveElderly();
  const isElderlyProfile = Boolean(elderlyContext?.isElderlyProfile || user?.role === 'ELDERLY');
  const handledResponse = useRef<string | null>(null);

  useEffect(() => {
    if (!i18nReady) {
      return;
    }
    void ensureNotificationChannels().catch(() => {
      // Best-effort: channel update only applies on Android native builds.
    });
  }, [i18nReady, language]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) {
        return;
      }
      const key = response.notification.request.identifier;
      if (handledResponse.current === key) {
        return;
      }
      handledResponse.current = key;
      const href = routeFromData(
        response.notification.request.content.data as Record<string, unknown> | undefined,
        { isElderlyProfile },
      );
      if (href) {
        router.push(href);
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(open);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router, isElderlyProfile]);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      if (data?.type === 'FAMILY_CHAT') {
        void import('@/services/syncService').then(({ runSyncSafe }) => runSyncSafe());
      }
    });
    return () => subscription.remove();
  }, []);

  return null;
}
