import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Dose } from '@/hooks/useTodayDoses';
import type { TodayTask } from '@/hooks/useTodayTasks';
import { t } from '@/i18n/core';
import { getReminderChannelId } from './pushNotifications';

const PRE_MINUTES = 10;
const RETRY_MINUTES = 10;
const MAX_RETRIES = 3;

type ReminderKind = 'dose' | 'task';

function doseKey(dose: Dose): string {
  return `${dose.prescription.id}:${dose.scheduledTime}`;
}

function identifier(kind: ReminderKind, key: string, slot: string): string {
  return `reminder:${kind}:${key}:${slot}`;
}

async function cancelGroup(kind: ReminderKind, key: string): Promise<void> {
  const slots = ['pre', 'due', 'retry1', 'retry2', 'retry3'];
  await Promise.all(
    slots.map((slot) =>
      Notifications.cancelScheduledNotificationAsync(identifier(kind, key, slot)),
    ),
  );
}

async function scheduleAt(
  id: string,
  when: Date,
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<void> {
  if (when.getTime() <= Date.now() + 1500) {
    return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title,
      body,
      data,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: getReminderChannelId() } : null),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
    },
  });
}

function scheduleSequence(
  kind: ReminderKind,
  key: string,
  dueAt: Date,
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<void[]> {
  const triggers: { slot: string; at: Date }[] = [
    { slot: 'pre', at: new Date(dueAt.getTime() - PRE_MINUTES * 60_000) },
    { slot: 'due', at: dueAt },
  ];
  for (let i = 1; i <= MAX_RETRIES; i += 1) {
    triggers.push({
      slot: `retry${i}`,
      at: new Date(dueAt.getTime() + i * RETRY_MINUTES * 60_000),
    });
  }
  return Promise.all(
    triggers.map(({ slot, at }) =>
      scheduleAt(identifier(kind, key, slot), at, title, body, { ...data, slot }),
    ),
  );
}

/** Rebuild local reminders for pending doses and timed tasks (all circle caregivers). */
export async function rescheduleCaregiverReminders(input: {
  doses: Dose[];
  tasks: TodayTask[];
}): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  const pendingDoses = input.doses.filter((dose) => dose.status === 'PENDING');
  const pendingTasks = input.tasks.filter(
    ({ task, scheduledTime }) => task.status === 'PENDING' && Boolean(scheduledTime),
  );

  await Notifications.cancelAllScheduledNotificationsAsync();

  await Promise.all(
    pendingDoses.map(async (dose) => {
      const key = doseKey(dose);
      const dueAt = new Date(dose.scheduledTime);
      const medName = dose.medication?.name ?? t('notifications:reminders.medicationFallback');
      const instructions =
        dose.prescription.instructions?.trim() || t('notifications:reminders.notProvided');
      await scheduleSequence(
        'dose',
        key,
        dueAt,
        t('notifications:reminders.doseTitle', { name: medName }),
        instructions,
        {
          kind: 'dose',
          doseKey: key,
          url: `easycare://medication?doseKey=${encodeURIComponent(key)}`,
        },
      );
    }),
  );

  await Promise.all(
    pendingTasks.map(async ({ task, scheduledTime, title }) => {
      if (!scheduledTime) {
        return;
      }
      const [hours, minutes] = scheduledTime.split(':').map(Number);
      const dueAt = new Date();
      dueAt.setHours(hours, minutes, 0, 0);
      const label = title || task.title || t('notifications:reminders.taskFallback');
      await scheduleSequence(
        'task',
        task.id,
        dueAt,
        t('notifications:reminders.taskTitle', { label }),
        t('notifications:reminders.taskBody'),
        {
          kind: 'task',
          taskId: task.id,
          url: `easycare://activities?taskId=${encodeURIComponent(task.id)}`,
        },
      );
    }),
  );
}

export async function cancelDoseReminders(
  prescriptionId: string,
  scheduledTime: number,
): Promise<void> {
  await cancelGroup('dose', `${prescriptionId}:${scheduledTime}`);
}

export async function cancelTaskReminders(taskId: string): Promise<void> {
  await cancelGroup('task', taskId);
}
