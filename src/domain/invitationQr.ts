export const INVITATION_CODE_LENGTH = 6;

const INVITE_CODE_REGEX = /^[A-Z0-9]{6}$/;

/**
 * Normalizes manual user input into up to 6 uppercase alphanumeric characters.
 */
export function sanitizeManualInviteCode(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, INVITATION_CODE_LENGTH);
}

/**
 * Builds the canonical payload encoded inside easyCare invitation QR codes.
 */
export function buildInvitationQrPayload(code: string): string {
  const normalized = sanitizeManualInviteCode(code);
  return `EASYCARE:${normalized}`;
}

/**
 * Extracts a 6-character invitation code from a scanned QR string or pasted text.
 * Supports:
 * - "EASYCARE:ABC234"
 * - "easycare://invite?code=ABC234" or URLs with ?code=ABC234
 * - Raw 6-char code "ABC234"
 */
export function parseInvitationCodeFromInput(raw: string): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const prefixMatch = /^easycare\s*:\s*([a-z0-9]{6})$/i.exec(trimmed);
  if (prefixMatch) {
    return prefixMatch[1].toUpperCase();
  }

  const queryMatch = /[?&]code=([a-z0-9]{6})(?:[&#]|$)/i.exec(trimmed);
  if (queryMatch) {
    return queryMatch[1].toUpperCase();
  }

  if (INVITE_CODE_REGEX.test(trimmed.toUpperCase())) {
    return trimmed.toUpperCase();
  }

  return null;
}
