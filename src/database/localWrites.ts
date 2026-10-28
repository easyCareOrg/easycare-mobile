import { database } from './index';

let enabled = false;
let generation = 0;

/** In-flight UI callbacks cannot enqueue writes after logout or into a new account. */
export function setLocalWritesEnabled(value: boolean): void {
  enabled = value;
  generation += 1;
}

export function writeLocal<T>(work: () => Promise<T>): Promise<T> {
  const current = generation;
  if (!enabled) return Promise.reject(new Error('Inicia sesión antes de guardar cambios.'));
  return database.write(async () => {
    if (!enabled || current !== generation) throw new Error('La sesión ha cambiado.');
    return work();
  });
}
