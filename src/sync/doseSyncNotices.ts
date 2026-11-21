export type DoseSyncNotice = {
  id: string;
  userId: string;
  elderlyId: string;
  message: string;
  reason: string | null;
  createdAt: number;
};

type Listener = () => void;

let notices: DoseSyncNotice[] = [];
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeDoseSyncNotices(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDoseSyncNotices(): DoseSyncNotice[] {
  return notices;
}

export function getDoseSyncNoticesForScope(
  userId: string | null | undefined,
  elderlyId: string | null | undefined,
): DoseSyncNotice[] {
  if (!userId || !elderlyId) {
    return [];
  }
  return notices.filter((notice) => notice.userId === userId && notice.elderlyId === elderlyId);
}

export function publishDoseSyncNotice(
  message: string,
  options: { userId: string; elderlyId: string; reason?: string | null },
): void {
  notices = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: options.userId,
      elderlyId: options.elderlyId,
      message,
      reason: options.reason ?? null,
      createdAt: Date.now(),
    },
    ...notices,
  ].slice(0, 8);
  emit();
}

export function dismissDoseSyncNotice(id: string): void {
  notices = notices.filter((notice) => notice.id !== id);
  emit();
}

export function clearDoseSyncNotices(): void {
  if (notices.length === 0) {
    return;
  }
  notices = [];
  emit();
}

export function clearDoseSyncNoticesForUser(userId: string): void {
  const next = notices.filter((notice) => notice.userId !== userId);
  if (next.length === notices.length) {
    return;
  }
  notices = next;
  emit();
}

export function messageForDoseConflictReason(reason: string | null | undefined): string {
  if (reason === 'DOSE_NO_LONGER_SCHEDULED') {
    return 'No se pudo sincronizar esa confirmación: esa toma ya no está prevista.';
  }
  if (reason === 'DOSE_ALREADY_RECORDED') {
    return 'No se pudo sincronizar esa confirmación: la toma ya estaba registrada en otro dispositivo.';
  }
  return 'No se pudo sincronizar esa confirmación de toma.';
}
