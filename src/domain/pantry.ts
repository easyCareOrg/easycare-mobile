export type PantryStatus = 'PENDING' | 'BOUGHT';

export interface PantryItemLike {
  id: string;
  name: string;
  status: PantryStatus;
}

export const PANTRY_NAME_MAX = 120;
export const PANTRY_NOTE_MAX = 200;
export const PANTRY_UNIT_MAX = 30;
export const PANTRY_BRAND_MAX = 80;
export const PANTRY_QUANTITY_MAX = 9999.99;

export const PANTRY_DEFAULT_UNITS = [
  'unit',
  'package',
  'jar',
  'box',
  'bottle',
  'kg',
  'liter',
] as const;

export function normalizePantryName(raw: string): string {
  return raw.trim().toLowerCase();
}

export function cleanPantryName(
  raw: string,
): { ok: true; value: string } | { ok: false; reason: 'empty' | 'tooLong' } {
  const value = raw.trim();
  if (value.length === 0) return { ok: false, reason: 'empty' };
  if (value.length > PANTRY_NAME_MAX) return { ok: false, reason: 'tooLong' };
  return { ok: true, value };
}

export function cleanPantryNote(raw: string): string | null {
  const value = raw.trim();
  return value.length === 0 ? null : value;
}

function findByStatus<T extends PantryItemLike>(
  items: T[],
  name: string,
  status: PantryStatus,
): T | undefined {
  const target = normalizePantryName(name);
  return items.find((item) => item.status === status && normalizePantryName(item.name) === target);
}

export function findPendingDuplicate<T extends PantryItemLike>(
  items: T[],
  name: string,
): T | undefined {
  return findByStatus(items, name, 'PENDING');
}

export function findBoughtMatch<T extends PantryItemLike>(items: T[], name: string): T | undefined {
  return findByStatus(items, name, 'BOUGHT');
}

export function cleanPantryQuantity(
  raw: string,
): { ok: true; value: number } | { ok: false; reason: 'required' | 'invalid' } {
  const text = raw.trim();
  if (text.length === 0) return { ok: false, reason: 'required' };
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) return { ok: false, reason: 'invalid' };
  const value = Number(text.replace(',', '.'));
  if (!(value > 0) || value > PANTRY_QUANTITY_MAX) return { ok: false, reason: 'invalid' };
  return { ok: true, value };
}

function cleanOptionalText(
  raw: string,
  max: number,
): { ok: true; value: string | null } | { ok: false; reason: 'tooLong' } {
  const value = raw.trim();
  if (value.length === 0) return { ok: true, value: null };
  if (value.length > max) return { ok: false, reason: 'tooLong' };
  return { ok: true, value };
}

export function cleanPantryUnit(
  raw: string,
): { ok: true; value: string | null } | { ok: false; reason: 'tooLong' } {
  return cleanOptionalText(raw, PANTRY_UNIT_MAX);
}

export function cleanPantryBrand(
  raw: string,
): { ok: true; value: string | null } | { ok: false; reason: 'tooLong' } {
  return cleanOptionalText(raw, PANTRY_BRAND_MAX);
}

export function sameUnit(a: string | null, b: string | null): boolean {
  return (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
}

export function addQuantities(a: number, b: number): number {
  return Math.round((a + b) * 100) / 100;
}

export type IncreaseDecision =
  | { kind: 'increase'; quantity: number }
  | { kind: 'setQuantity'; quantity: number }
  | { kind: 'edit'; reason: 'otherUnit' | 'overMax' };

export function increaseDecision(
  existing: { quantity: number | null; unit: string | null },
  incoming: { quantity: number; unit: string | null },
): IncreaseDecision {
  if (existing.quantity === null) return { kind: 'setQuantity', quantity: incoming.quantity };
  if (!sameUnit(existing.unit, incoming.unit)) {
    return { kind: 'edit', reason: 'otherUnit' };
  }
  const total = addQuantities(existing.quantity, incoming.quantity);
  // Por encima del máximo el backend rechazaría la fila al sincronizar: se obliga a editarla.
  if (total > PANTRY_QUANTITY_MAX) return { kind: 'edit', reason: 'overMax' };
  return { kind: 'increase', quantity: total };
}
