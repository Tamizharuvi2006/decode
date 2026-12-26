import type { IdentifierType, ValidationIssue, ValidationResult } from '../types/validation';
import { normalizeIdentifier } from './normalize';

export function issue(
  code: string,
  field: string,
  message: string,
  severity: 'error' | 'warning' = 'error',
  expected?: string,
  actual?: string,
): ValidationIssue {
  return { code, field, message, severity, expected, actual };
}

export function resultFor(input: string, identifierType: IdentifierType): ValidationResult {
  return {
    originalInput: input,
    normalizedInput: normalizeIdentifier(input),
    identifierType,
    status: 'invalid',
    structuralValid: false,
    decoded: null,
    errors: [],
    warnings: [],
    registryVerification: 'not_checked',
  };
}

export function finish(result: ValidationResult): ValidationResult {
  result.status = result.errors.length ? 'invalid' : result.warnings.length ? 'uncertain' : 'valid';
  return result;
}
