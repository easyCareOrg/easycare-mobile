export const FAMILY_CHAT_HISTORY_LIMIT = 500;

export type MessageDeliveryStatus = 'pending' | 'sent' | 'read';

export type FamilyChatStatusInput = {
  messageId: string;
  senderId: string;
  createdAtMs: number;
  isSynced: boolean;
  readsByMessageId: ReadonlyMap<string, ReadonlySet<string>>;
  activeMembers: readonly { userId: string; createdAt: number }[];
};

/**
 * pending = not synced yet; sent = on server; read = every required ACTIVE member
 * (membership created at/before the message, excluding sender) has a read receipt.
 */
export function resolveDeliveryStatus(params: FamilyChatStatusInput): MessageDeliveryStatus {
  const { messageId, senderId, createdAtMs, isSynced, readsByMessageId, activeMembers } = params;
  if (!isSynced) {
    return 'pending';
  }

  const requiredReaders = activeMembers
    .filter((member) => member.userId !== senderId && member.createdAt <= createdAtMs)
    .map((member) => member.userId);

  if (requiredReaders.length === 0) {
    return 'read';
  }

  const readers = readsByMessageId.get(messageId) ?? new Set<string>();
  const allRead = requiredReaders.every((userId) => readers.has(userId));
  return allRead ? 'read' : 'sent';
}
