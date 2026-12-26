import type { ValidationResult } from '../types/validation';
import { LLPIN_REGEX } from './constants';
import { finish, issue, resultFor } from './issues';

export function validateLLPIN(input: string): ValidationResult {
  const result = resultFor(input, 'LLPIN');
  const value = result.normalizedInput;
  const add = (
    code: string,
    field: string,
    message: string,
    expected?: string,
    actual?: string,
  ) => {
    result.errors.push(issue(code, field, message, 'error', expected, actual));
  };
  if (value.length !== 8) {
    add(
      'INVALID_LENGTH',
      'identifier',
      'An LLPIN must contain exactly eight characters.',
      '8',
      String(value.length),
    );
  }
  if (/[^A-Z0-9-]/.test(value)) {
    add(
      'INVALID_CHARACTER',
      'identifier',
      'An LLPIN may contain only ASCII letters, digits and a hyphen.',
    );
  }
  // Only inspect fixed positions when the length matches. A missing separator
  // shifts every following field, so report it without guessing the serial.
  if (value.length === 8) {
    if (!/^[A-Z]{3}$/.test(value.slice(0, 3))) {
      add(
        'INVALID_LLPIN_PREFIX',
        'prefix',
        'The LLPIN prefix must contain three letters.',
        '3 letters',
        value.slice(0, 3),
      );
    }
    if (value[3] !== '-') {
      add(
        'INVALID_LLPIN_SEPARATOR',
        'separator',
        'A hyphen must follow the LLPIN prefix.',
        '-',
        value[3],
      );
    } else if (!/^[0-9]{4}$/.test(value.slice(4))) {
      add(
        'INVALID_LLPIN_SERIAL',
        'serialNumber',
        'The LLPIN serial must contain four digits.',
        '4 digits',
        value.slice(4),
      );
    }
  } else if (/^[A-Z]{3}[0-9]{4}$/.test(value)) {
    add('INVALID_LLPIN_SEPARATOR', 'separator', 'A hyphen must follow the LLPIN prefix.', '-', '');
  } else if (value.length <= 12 && value.includes('-')) {
    const parts = value.split('-');
    if (parts.length !== 2) {
      add('INVALID_LLPIN_SEPARATOR', 'separator', 'An LLPIN must contain one hyphen.');
    } else {
      if (!/^[A-Z]{3}$/.test(parts[0])) {
        add('INVALID_LLPIN_PREFIX', 'prefix', 'The LLPIN prefix must contain three letters.');
      }
      if (!/^[0-9]{4}$/.test(parts[1])) {
        add('INVALID_LLPIN_SERIAL', 'serialNumber', 'The LLPIN serial must contain four digits.');
      }
    }
  }
  result.structuralValid = LLPIN_REGEX.test(value);
  if (result.structuralValid) {
    result.decoded = {
      kind: 'LLPIN',
      entityType: 'Limited Liability Partnership',
      jurisdiction: 'not_determined',
      prefix: value.slice(0, 3),
      serialNumber: value.slice(4),
      state: null,
      incorporationYear: null,
      industry: null,
      companyName: null,
      listingStatus: 'not_applicable',
    };
  }
  return finish(result);
}
