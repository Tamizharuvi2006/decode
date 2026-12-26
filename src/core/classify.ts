import type { IdentifierType } from '../types/validation';
import { CIN_REGEX, LLPIN_REGEX } from './constants';
import { normalizeIdentifier } from './normalize';

export function classifyIdentifier(input: string): IdentifierType {
  const value = normalizeIdentifier(input);
  if (CIN_REGEX.test(value)) return 'CIN';
  if (LLPIN_REGEX.test(value)) return 'LLPIN';
  // Route only recognisable shapes to detailed validators. Ambiguous input
  // remains UNKNOWN, including short arbitrary words.
  if (value.length === 21) {
    const fields = [
      /^[LU]$/.test(value.slice(0, 1)),
      /^[0-9]{5}$/.test(value.slice(1, 6)),
      /^[A-Z]{2}$/.test(value.slice(6, 8)),
      /^[0-9]{4}$/.test(value.slice(8, 12)),
      /^[A-Z]{3}$/.test(value.slice(12, 15)),
      /^[0-9]{6}$/.test(value.slice(15)),
    ];
    if (fields.filter(Boolean).length >= 4) return 'CIN';
  }
  if (/^[LU][0-9]{5}/.test(value) && value.length >= 16 && value.length <= 26) return 'CIN';
  if (/^[^\s-]{1,5}-/.test(value) && value.length <= 12) {
    const separator = value.indexOf('-');
    const serial = value.slice(separator + 1);
    if (/[0-9]/.test(serial) || (separator === 3 && serial.length === 4)) return 'LLPIN';
  }
  if (/^[A-Z0-9]{3}[^A-Z0-9][0-9]{4}$/.test(value)) return 'LLPIN';
  if (/^[A-Z]{3}[0-9]{4}$/.test(value)) return 'LLPIN';
  return 'UNKNOWN';
}
