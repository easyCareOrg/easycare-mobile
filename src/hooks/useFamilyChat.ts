import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import { resolveDeliveryStatus, type MessageDeliveryStatus } from '@/domain/familyChatStatus';
import type { CareMembership, FamilyMessage, FamilyMessageRead, User } from '@/database/models';
import { useSyncStatus } from '@/sync/SyncProvider';

export type FamilyChatMessageItem = {
  message: FamilyMessage;
  senderName: string;
  isMine: boolean;
  status: MessageDeliveryStatus;
};

type Loaded<T> = { key: string; records: T[] };

const PENDING_STATUS_POLL_MS = 500;

async function fetchCircleMessages(elderlyId: string): Promise<FamilyMessage[]> {
  return database
    .get<FamilyMessage>('family_messages')
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('created_at', Q.desc))
    .fetch();
}

async function fetchCircleReads(elderlyId: string): Promise<FamilyMessageRead[]> {
  return database
    .get<FamilyMessageRead>('family_message_reads')
    .query(Q.where('elderly_id', elderlyId))
    .fetch();
}

export function useFamilyChat(elderlyId: string | null, currentUserId: string | null) {
  const loadKey = elderlyId && currentUserId ? `${elderlyId}:${currentUserId}` : null;
  const sync = useSyncStatus();
  const { t } = useTranslation('common');
  const [messages, setMessages] = useState<Loaded<FamilyMessage> | null>(null);
  const [reads, setReads] = useState<Loaded<FamilyMessageRead> | null>(null);
  const [memberships, setMemberships] = useState<Loaded<CareMembership> | null>(null);
  const [usersById, setUsersById] = useState<ReadonlyMap<string, User>>(new Map());
  // Watermelon mutates `_status` in place; this forces React to re-read it.
  const [statusTick, setStatusTick] = useState(0);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = database
      .get<FamilyMessage>('family_messages')
      .query(Q.where('elderly_id', elderlyId), Q.sortBy('created_at', Q.desc))
      .observe()
      .subscribe((rows) => {
        setMessages({ key: elderlyId, records: rows });
        setStatusTick((value) => value + 1);
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = database
      .get<FamilyMessageRead>('family_message_reads')
      .query(Q.where('elderly_id', elderlyId))
      .observe()
      .subscribe((rows) => {
        setReads({ key: elderlyId, records: rows });
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = database
      .get<CareMembership>('care_memberships')
      .query(Q.where('elderly_id', elderlyId), Q.where('status', 'ACTIVE'))
      .observe()
      .subscribe((rows) => {
        setMemberships({ key: elderlyId, records: rows });
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  useEffect(() => {
    const subscription = database
      .get<User>('users')
      .query()
      .observe()
      .subscribe((rows) => {
        const map = new Map<string, User>();
        for (const user of rows) {
          map.set(user.id, user);
        }
        setUsersById(map);
      });
    return () => subscription.unsubscribe();
  }, []);

  // After every sync pass, re-fetch so delivery ticks pick up `_status` / new reads.
  useEffect(() => {
    if (!elderlyId || sync.status === 'syncing') {
      return undefined;
    }
    let cancelled = false;
    void (async () => {
      const [nextMessages, nextReads] = await Promise.all([
        fetchCircleMessages(elderlyId),
        fetchCircleReads(elderlyId),
      ]);
      if (cancelled) {
        return;
      }
      setMessages({ key: elderlyId, records: nextMessages });
      setReads({ key: elderlyId, records: nextReads });
      setStatusTick((value) => value + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [elderlyId, sync.lastSyncedAt, sync.pendingCount, sync.status]);

  const currentMessages = useMemo(
    () => (elderlyId && messages?.key === elderlyId ? messages.records : ([] as FamilyMessage[])),
    [elderlyId, messages],
  );
  const currentReads = useMemo(
    () => (elderlyId && reads?.key === elderlyId ? reads.records : ([] as FamilyMessageRead[])),
    [elderlyId, reads],
  );
  const currentMemberships = useMemo(
    () =>
      elderlyId && memberships?.key === elderlyId ? memberships.records : ([] as CareMembership[]),
    [elderlyId, memberships],
  );

  const hasPendingOwnMessages = useMemo(() => {
    void statusTick;
    if (!currentUserId) {
      return false;
    }
    return currentMessages.some(
      (message) => message.senderId === currentUserId && message._raw._status !== 'synced',
    );
  }, [currentMessages, currentUserId, statusTick]);

  // While own messages are still pending, poll `_status` until Watermelon marks them synced.
  useEffect(() => {
    if (!hasPendingOwnMessages) {
      return undefined;
    }
    const interval = setInterval(() => {
      setStatusTick((value) => value + 1);
    }, PENDING_STATUS_POLL_MS);
    return () => clearInterval(interval);
  }, [hasPendingOwnMessages]);

  const readsByMessageId = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const read of currentReads) {
      const set = map.get(read.messageId) ?? new Set<string>();
      set.add(read.userId);
      map.set(read.messageId, set);
    }
    return map;
  }, [currentReads]);

  const activeMembers = useMemo(
    () =>
      currentMemberships.map((membership) => ({
        userId: membership.userId,
        createdAt: membership.createdAt.getTime(),
      })),
    [currentMemberships],
  );

  const items = useMemo<FamilyChatMessageItem[]>(() => {
    void statusTick;
    if (!currentUserId) {
      return [];
    }
    return currentMessages.map((message) => {
      const sender = usersById.get(message.senderId);
      const senderName = sender
        ? `${sender.firstName} ${sender.lastName}`.trim() || t('member.fallbackName')
        : t('member.fallbackName');
      const isSynced = message._raw._status === 'synced';
      return {
        message,
        senderName,
        isMine: message.senderId === currentUserId,
        status: resolveDeliveryStatus({
          messageId: message.id,
          senderId: message.senderId,
          createdAtMs: message.createdAt.getTime(),
          isSynced,
          readsByMessageId,
          activeMembers,
        }),
      };
    });
  }, [activeMembers, currentMessages, currentUserId, readsByMessageId, statusTick, t, usersById]);

  const unreadMessageIds = useMemo(() => {
    if (!currentUserId) {
      return [] as string[];
    }
    const myReads = new Set(
      currentReads.filter((read) => read.userId === currentUserId).map((read) => read.messageId),
    );
    return currentMessages
      .filter((message) => message.senderId !== currentUserId && !myReads.has(message.id))
      .map((message) => message.id);
  }, [currentMessages, currentReads, currentUserId]);

  const listExtraData = useMemo(
    () =>
      items.map((item) => `${item.message.id}:${item.status}`).join('|') +
      `|${statusTick}|${sync.lastSyncedAt ?? 0}`,
    [items, statusTick, sync.lastSyncedAt],
  );

  return {
    items,
    unreadMessageIds,
    unreadCount: unreadMessageIds.length,
    listExtraData,
    isLoading: Boolean(loadKey) && (messages?.key !== elderlyId || reads?.key !== elderlyId),
  };
}

export function useFamilyChatUnreadCount(elderlyId: string | null, currentUserId: string | null) {
  const { unreadCount } = useFamilyChat(elderlyId, currentUserId);
  return unreadCount;
}
