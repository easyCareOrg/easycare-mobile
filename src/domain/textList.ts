/**
 * Lists stored as plain text, e.g. `elderlies.allergies` and `elderlies.pathologies`:
 * `"Penicilina, Ibuprofeno"`. Not JSON.
 *
 * Commas are the canonical separator. Semicolons and line breaks are also accepted when
 * reading, because older free-text values may use them.
 */
const SEPARATOR = /[,;\n\r]+/;

/** Splits, trims, drops empty items and duplicates (case-insensitive, first spelling wins). */
export function parseList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const token of raw.split(SEPARATOR)) {
    const item = token.trim();
    const key = item.toLocaleLowerCase('es-ES');
    if (!item || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}

/**
 * Canonical text for storage and the API; `null` when there is nothing to store.
 * An item that itself contains separators becomes several items.
 */
export function joinList(items: readonly string[]): string | null {
  const normalized = parseList(items.join(','));
  return normalized.length > 0 ? normalized.join(', ') : null;
}

/** Case-insensitive membership check. */
export function listIncludes(items: readonly string[], item: string): boolean {
  const key = item.trim().toLocaleLowerCase('es-ES');
  return items.some((candidate) => candidate.trim().toLocaleLowerCase('es-ES') === key);
}

/** Adds the item if missing, removes it if present (case-insensitive). */
export function toggleListItem(items: readonly string[], item: string): string[] {
  const key = item.trim().toLocaleLowerCase('es-ES');
  if (!key) return [...items];
  return listIncludes(items, item)
    ? items.filter((candidate) => candidate.trim().toLocaleLowerCase('es-ES') !== key)
    : [...items, item.trim()];
}
