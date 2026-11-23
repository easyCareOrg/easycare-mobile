import { Q } from '@nozbe/watermelondb';
import {
  FAMILY_CHAT_HISTORY_LIMIT,
  resolveDeliveryStatus,
  type MessageDeliveryStatus,
} from '@/domain/familyChatStatus';
import { database } from '../index';
import { familyMessageReadId } from '../ids';
import { writeLocal } from '../localWrites';
import { CareMembership, FamilyMessage, FamilyMessageRead } from '../models';

export { FAMILY_CHAT_HISTORY_LIMIT, resolveDeliveryStatus, type MessageDeliveryStatus };

const LOCAL_MEDIA_PLACEHOLDER = 'pending://local';

export async function sendFamilyMessage(params: {
  elderlyId: string;
  senderId: string;
  body: string;
}): Promise<FamilyMessage> {
  const body = params.body.trim();
  if (!body) {
    throw new Error('El mensaje no puede estar vacío.');
  }

  return writeLocal(async () => {
    return database.get<FamilyMessage>('family_messages').create((record) => {
      record.elderlyId = params.elderlyId;
      record.senderId = params.senderId;
      record.body = body;
      record.contentType = 'text';
      record.mediaUrl = null;
      record.mediaUrlType = null;
      record.localMediaPath = null;
    });
  });
}

export async function sendFamilyImageMessage(params: {
  elderlyId: string;
  senderId: string;
  localUri: string;
  caption?: string;
}): Promise<FamilyMessage> {
  const localUri = params.localUri.trim();
  if (!localUri) {
    throw new Error('La imagen es obligatoria.');
  }
  const caption = (params.caption ?? '').trim();

  return writeLocal(async () => {
    return database.get<FamilyMessage>('family_messages').create((record) => {
      record.elderlyId = params.elderlyId;
      record.senderId = params.senderId;
      record.body = caption;
      record.contentType = 'image';
      record.mediaUrl = LOCAL_MEDIA_PLACEHOLDER;
      record.mediaUrlType = 'LOCAL';
      record.localMediaPath = localUri;
    });
  });
}

export async function softDeleteFamilyMessage(message: FamilyMessage): Promise<void> {
  await writeLocal(async () => {
    await message.markAsDeleted();
  });
}

export async function markMessagesRead(params: {
  elderlyId: string;
  userId: string;
  messageIds: string[];
}): Promise<void> {
  const uniqueIds = [...new Set(params.messageIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return;
  }

  await writeLocal(async () => {
    const now = Date.now();
    for (const messageId of uniqueIds) {
      const readId = familyMessageReadId(messageId, params.userId);
      try {
        const existing = await database.get<FamilyMessageRead>('family_message_reads').find(readId);
        await existing.update((record) => {
          record.messageId = messageId;
          record.userId = params.userId;
          record.elderlyId = params.elderlyId;
          record.readAt = new Date(now);
        });
      } catch {
        await database.get<FamilyMessageRead>('family_message_reads').create((record) => {
          record._raw.id = readId;
          record.messageId = messageId;
          record.userId = params.userId;
          record.elderlyId = params.elderlyId;
          record.readAt = new Date(now);
        });
      }
    }
  });
}

/** Drops oldest local messages beyond the history cap for one circle. */
export async function pruneFamilyMessagesLocally(elderlyId: string): Promise<void> {
  const messages = await database
    .get<FamilyMessage>('family_messages')
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('created_at', Q.desc))
    .fetch();

  if (messages.length <= FAMILY_CHAT_HISTORY_LIMIT) {
    return;
  }

  const excess = messages.slice(FAMILY_CHAT_HISTORY_LIMIT);
  await writeLocal(async () => {
    for (const message of excess) {
      await message.destroyPermanently();
    }
  });
}

export async function fetchActiveMemberUserIds(elderlyId: string): Promise<string[]> {
  const memberships = await database
    .get<CareMembership>('care_memberships')
    .query(Q.where('elderly_id', elderlyId), Q.where('status', 'ACTIVE'))
    .fetch();
  return memberships.map((row) => row.userId);
}
