import { database } from './index';

let enabled = false;
/** Bumped on login/logout enable toggles. */
let generation = 0;
/**
 * Bumped when the active care person (or signed-in user) changes.
 * Stale Alert/form callbacks keep an old contextGeneration and must be rejected.
 */
let contextGeneration = 0;
let activeWriteContext: { userId: string; elderlyId: string } | null = null;

/** Captured when a form/confirm dialog opens. */
export type LocalWriteToken = {
  generation: number;
  contextGeneration: number;
  userId: string;
  elderlyId: string;
};

/** In-flight UI callbacks cannot enqueue writes after logout or into a new account. */
export function setLocalWritesEnabled(value: boolean): void {
  enabled = value;
  generation += 1;
  if (!value) {
    activeWriteContext = null;
    contextGeneration += 1;
  }
}

/**
 * ActiveElderlyProvider publishes the live user+elderly. Changing person invalidates
 * tokens even when the session generation stays the same.
 */
export function setLocalWriteContext(next: { userId: string; elderlyId: string } | null): void {
  const same =
    (activeWriteContext === null && next === null) ||
    (activeWriteContext !== null &&
      next !== null &&
      activeWriteContext.userId === next.userId &&
      activeWriteContext.elderlyId === next.elderlyId);
  if (same) {
    return;
  }
  activeWriteContext = next;
  contextGeneration += 1;
}

export function getLocalWriteGeneration(): number {
  return generation;
}

export function getLocalWriteContextGeneration(): number {
  return contextGeneration;
}

export function getActiveLocalWriteContext(): { userId: string; elderlyId: string } | null {
  return activeWriteContext;
}

export function captureLocalWriteToken(userId: string, elderlyId: string): LocalWriteToken {
  return { generation, contextGeneration, userId, elderlyId };
}

/**
 * Validates against the LIVE write context, not against caller-supplied ids.
 * A stale Alert callback that still holds tokenA + argsA is rejected after the
 * active elderly switches to B, because contextGeneration / activeWriteContext changed.
 */
export function assertLocalWriteToken(token: LocalWriteToken): void {
  if (!enabled) {
    throw new Error('Inicia sesión antes de guardar cambios.');
  }
  if (token.generation !== generation) {
    throw new Error('La sesión ha cambiado.');
  }
  if (token.contextGeneration !== contextGeneration) {
    throw new Error('El contexto de cuidado ha cambiado.');
  }
  if (
    !activeWriteContext ||
    token.userId !== activeWriteContext.userId ||
    token.elderlyId !== activeWriteContext.elderlyId
  ) {
    throw new Error('El contexto de cuidado ha cambiado.');
  }
}

export function writeLocal<T>(work: () => Promise<T>): Promise<T> {
  const current = generation;
  if (!enabled) return Promise.reject(new Error('Inicia sesión antes de guardar cambios.'));
  return database.write(async () => {
    if (!enabled || current !== generation) throw new Error('La sesión ha cambiado.');
    return work();
  });
}

/**
 * Same as writeLocal, but rejects when the captured form token no longer matches
 * the live care context (stale Alert/confirm after switching person/account).
 */
export function writeLocalWithToken<T>(token: LocalWriteToken, work: () => Promise<T>): Promise<T> {
  assertLocalWriteToken(token);
  const sessionGen = token.generation;
  const contextGen = token.contextGeneration;
  return database.write(async () => {
    if (!enabled || sessionGen !== generation) throw new Error('La sesión ha cambiado.');
    if (contextGen !== contextGeneration) throw new Error('El contexto de cuidado ha cambiado.');
    if (
      !activeWriteContext ||
      token.userId !== activeWriteContext.userId ||
      token.elderlyId !== activeWriteContext.elderlyId
    ) {
      throw new Error('El contexto de cuidado ha cambiado.');
    }
    return work();
  });
}
