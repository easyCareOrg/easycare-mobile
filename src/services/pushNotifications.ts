import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { registerPushToken, unregisterPushToken } from '@/api/endpoints/devices';
import { t } from '@/i18n/core';

const CARE_ALERT_CHANNEL = 'care-alerts';
const CARE_MESSAGES_CHANNEL = 'care-messages';
const REMINDER_CHANNEL = 'care-reminders';

let currentToken: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(CARE_ALERT_CHANNEL, {
    name: t('notifications:channels.careAlerts'),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
  await Notifications.setNotificationChannelAsync(CARE_MESSAGES_CHANNEL, {
    name: t('notifications:channels.familyChat'),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: t('notifications:channels.reminders'),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 100, 200],
  });
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }

  await ensureNotificationChannels();

  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== 'granted') {
    return null;
  }

  const projectId =
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

  const tokenResponse = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();
  const token = tokenResponse.data;
  currentToken = token;
  try {
    await registerPushToken(token, Platform.OS);
  } catch (error) {
    console.warn('[push] Failed to register token with backend', error);
  }
  return token;
}

export async function unregisterCurrentPushToken(): Promise<void> {
  if (!currentToken) {
    return;
  }
  try {
    await unregisterPushToken(currentToken);
  } catch (error) {
    console.warn('[push] Failed to unregister token', error);
  } finally {
    currentToken = null;
  }
}

export function getReminderChannelId(): string {
  return REMINDER_CHANNEL;
}
