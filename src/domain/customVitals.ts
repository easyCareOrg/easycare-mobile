export const CUSTOM_VITAL_NAME_MAX = 60;
export const CUSTOM_VITAL_UNIT_MAX = 30;
export const CUSTOM_VITAL_TYPE_KEY = 'CUSTOM' as const;

export type CustomVitalTypeLike = {
  id: string;
  elderlyId: string;
  name: string;
  unit: string;
};

export type CustomVitalValidationErrorCode =
  'NAME_REQUIRED' | 'NAME_TOO_LONG' | 'NAME_DUPLICATE' | 'UNIT_TOO_LONG';

export type CustomVitalValidationResult =
  | { ok: true; name: string; unit: string }
  | { ok: false; field: 'name' | 'unit'; code: CustomVitalValidationErrorCode };

export const PREDEFINED_VITAL_NORMALIZED_NAMES: ReadonlySet<string> = new Set([
  'tension arterial',
  'presion arterial',
  'tensio arterial',
  'pressio arterial',
  'blood pressure',
  'blood_pressure',
  'saturacion o2',
  'saturacion de oxigeno',
  'saturacio o2',
  "saturacio d'oxigen",
  'o2 saturation',
  'oxygen saturation',
  'oxygen_saturation',
  'pulso',
  'frecuencia cardiaca',
  'pols',
  'frequencia cardiaca',
  'pulse',
  'heart rate',
  'heart_rate',
  'glucosa',
  'glucose',
  'temperatura',
  'temperature',
  'peso',
  'pes',
  'weight',
]);

/** Trims outer whitespace and collapses consecutive spaces into one. */
export function cleanCustomVitalText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Normalizes a vital sign name for duplicate comparison (NFKD, strips diacritics/subscripts,
 * lowercases, and collapses whitespace). Must match backend CustomVitalFields.normalizeName.
 */
export function normalizeCustomVitalName(raw: string | null | undefined): string {
  const cleaned = cleanCustomVitalText(raw);
  if (!cleaned) {
    return '';
  }
  return cleaned
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isPredefinedVitalName(name: string): boolean {
  const normalized = normalizeCustomVitalName(name);
  return normalized.length > 0 && PREDEFINED_VITAL_NORMALIZED_NAMES.has(normalized);
}

/** Validates a custom vital name and optional unit against predefined vitals and the elderly's custom vitals. */
export function validateCustomVitalInput(
  input: { name: string; unit: string },
  existingForElderly: readonly Pick<CustomVitalTypeLike, 'name'>[],
): CustomVitalValidationResult {
  const name = cleanCustomVitalText(input.name);
  if (!name) {
    return { ok: false, field: 'name', code: 'NAME_REQUIRED' };
  }
  if (name.length > CUSTOM_VITAL_NAME_MAX) {
    return { ok: false, field: 'name', code: 'NAME_TOO_LONG' };
  }

  const normalized = normalizeCustomVitalName(name);
  if (PREDEFINED_VITAL_NORMALIZED_NAMES.has(normalized)) {
    return { ok: false, field: 'name', code: 'NAME_DUPLICATE' };
  }
  if (existingForElderly.some((item) => normalizeCustomVitalName(item.name) === normalized)) {
    return { ok: false, field: 'name', code: 'NAME_DUPLICATE' };
  }

  const unit = cleanCustomVitalText(input.unit);
  if (unit.length > CUSTOM_VITAL_UNIT_MAX) {
    return { ok: false, field: 'unit', code: 'UNIT_TOO_LONG' };
  }

  return { ok: true, name, unit };
}

/** Checks whether a vital sign numeric text input parses to a strict finite decimal number. */
export function isFiniteVitalNumberInput(raw: string): boolean {
  return parseVitalNumberInput(raw) !== null;
}

/** Parses an integer or decimal input (`.` or `,`) cleanly, returning `null` if invalid. */
export function parseVitalNumberInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Filter/chip key distinguishing predefined vital types from per-type custom vitals. */
export function buildVitalFilterKey(type: string, customVitalTypeId?: string | null): string {
  if (type === CUSTOM_VITAL_TYPE_KEY && customVitalTypeId) {
    return `${CUSTOM_VITAL_TYPE_KEY}:${customVitalTypeId}`;
  }
  return type;
}

/**
 * Removes stale custom vital filter keys (`CUSTOM:<id>`) that do not belong to the
 * active elderly's custom vital types, while keeping predefined vital filter keys.
 */
export function sanitizeSelectedVitalFilters(
  selectedTypes: readonly string[],
  validCustomVitalIds: readonly string[],
): string[] {
  if (selectedTypes.length === 0) {
    return [];
  }
  const validCustomKeys = new Set(
    validCustomVitalIds.map((id) => buildVitalFilterKey(CUSTOM_VITAL_TYPE_KEY, id)),
  );
  return selectedTypes.filter(
    (key) => !key.startsWith(`${CUSTOM_VITAL_TYPE_KEY}:`) || validCustomKeys.has(key),
  );
}

export function formatCustomVitalSelectorLabel(name: string, unit: string): string {
  const cleanName = cleanCustomVitalText(name);
  const cleanUnit = cleanCustomVitalText(unit);
  return cleanUnit ? `${cleanName} (${cleanUnit})` : cleanName;
}
