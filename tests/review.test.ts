import { describe, expect, it } from 'vitest';
import { validateBatch, validateIdentifier, validateLLPIN } from '../src/core';

describe('Phase 1.1 adversarial review', () => {
  it.each([
    ['X62013MH2023PTC411571', 'INVALID_LISTING_STATUS'],
    ['U62013M12023PTC411571', 'INVALID_STATE_CODE_FORMAT'],
    ['U62013MH20A3PTC411571', 'INVALID_YEAR_FORMAT'],
    ['U62013MH2023PT1411571', 'INVALID_COMPANY_TYPE_FORMAT'],
    ['AAA1234', 'INVALID_LLPIN_SEPARATOR'],
    ['AA-1234', 'INVALID_LLPIN_PREFIX'],
    ['AAA-123', 'INVALID_LLPIN_SERIAL'],
    ['AAA_1234', 'INVALID_LLPIN_SEPARATOR'],
    ['A1A-1234', 'INVALID_LLPIN_PREFIX'],
    ['AAA-12A4', 'INVALID_LLPIN_SERIAL'],
    ['AAA–1234', 'INVALID_LLPIN_SEPARATOR'],
    ['AAA\t1234', 'INVALID_LLPIN_SEPARATOR'],
    ['AAA\u200B-1234', 'INVALID_CHARACTER'],
    ['АAA-1234', 'INVALID_CHARACTER'],
    ['AAA-１２３４', 'INVALID_CHARACTER'],
    ['AAA-12 4', 'INVALID_CHARACTER'],
    ['U62013MH2023PTC41\t571', 'INVALID_CHARACTER'],
  ])('rejects malformed %j without changing the input', (input, code) => {
    const result = validateIdentifier(input, { currentYear: 2026 });
    expect(result.originalInput).toBe(input);
    expect(result.normalizedInput).toBe(input);
    expect(result.status).toBe('invalid');
    expect(result.structuralValid).toBe(false);
    expect(result.errors.map((error) => error.code)).toContain(code);
    expect(result.registryVerification).toBe('not_checked');
  });

  it('leaves ambiguous strings unclassified', () => {
    for (const input of ['foo-bar', 'U1ABCDEFGHIJKLMNO', 'hello', 'A'.repeat(100_000)]) {
      const result = validateIdentifier(input);
      expect(result.identifierType).toBe('UNKNOWN');
      expect(result.status).toBe('invalid');
    }
    expect(validateLLPIN('-'.repeat(100_000)).errors[0].code).toBe('INVALID_LENGTH');
  });

  it.each([
    ['AP', 'Andhra Pradesh'],
    ['TG', 'Telangana (historical code)'],
    ['TS', 'Telangana'],
    ['OR', 'Odisha (historical code)'],
    ['OD', 'Odisha'],
  ])('retains the state reference for %s', (code, name) => {
    const result = validateIdentifier('U17110' + code + '1973PLC019786', { currentYear: 2026 });
    expect(result.status).toBe('valid');
    expect(result.decoded).toMatchObject({
      stateCode: code,
      stateName: name,
      registrationNumber: '019786',
      industryCode: '17110',
      industryDescription: null,
    });
  });

  it.each([
    ['OPC', 'One person company'],
    ['NPL', 'Not-for-profit licensed company'],
    ['GOI', 'Central government company'],
    ['SGC', 'State government company'],
    ['ULL', 'Public company with unlimited liability'],
    ['ULT', 'Private company with unlimited liability'],
    ['FTC', 'Private limited subsidiary of a foreign company'],
  ])('decodes the documented company reference %s', (code, description) => {
    const result = validateIdentifier('U17110MH2023' + code + '000001', { currentYear: 2026 });
    expect(result.decoded).toMatchObject({
      companyTypeCode: code,
      companyTypeDescription: description,
    });
    expect(result.status).toBe('valid');
  });

  it('keeps unknown and conflicting references uncertain', () => {
    const unknown = validateIdentifier('U17110ZZ2023XYZ000001', { currentYear: 2026 });
    expect(unknown.status).toBe('uncertain');
    expect(unknown.structuralValid).toBe(true);
    expect(unknown.decoded).toMatchObject({ stateName: null, companyTypeDescription: null });
    expect(unknown.warnings.map((item) => item.code)).toEqual([
      'UNKNOWN_STATE_CODE',
      'UNKNOWN_COMPANY_TYPE',
    ]);
    const flc = validateIdentifier('U17110MH2023FLC000001', { currentYear: 2026 });
    expect(flc.status).toBe('uncertain');
    expect(flc.decoded).toMatchObject({ companyTypeDescription: null });
    expect(flc.warnings.map((item) => item.code)).toEqual(['AMBIGUOUS_COMPANY_TYPE']);
  });

  it('checks the current year boundary independently of structure', () => {
    const past = validateIdentifier('U17110MH2025PTC000001', { currentYear: 2026 });
    const present = validateIdentifier('U17110MH2026PTC000001', { currentYear: 2026 });
    const future = validateIdentifier('U17110MH2027PTC000001', { currentYear: 2026 });
    expect([past.status, present.status, future.status]).toEqual(['valid', 'valid', 'invalid']);
    expect(future.structuralValid).toBe(true);
    expect(future.errors[0].code).toBe('FUTURE_INCORPORATION_YEAR');
  });

  it('counts uncertain results and preserves mixed-case duplicates', () => {
    const batch = validateBatch('AAA-0001\naaa-0001\nU17110ZZ2023XYZ000001\nBAD', {
      currentYear: 2026,
    });
    expect(batch).toMatchObject({
      total: 4,
      valid: 2,
      uncertain: 1,
      invalid: 1,
      duplicateCount: 1,
    });
    expect(batch.results[1].duplicateOfLine).toBe(1);
    expect(batch.results.map((result) => result.registryVerification)).toEqual([
      'not_checked',
      'not_checked',
      'not_checked',
      'not_checked',
    ]);
  });

  it('enforces the default character boundary without truncation', () => {
    const input = ' '.repeat(999_992) + 'AAA-1234';
    expect(validateBatch(input).total).toBe(1);
    const over = validateBatch(input + ' ');
    expect(over.results).toEqual([]);
    expect(over.batchIssues[0]).toMatchObject({ code: 'INPUT_LIMIT_EXCEEDED', field: 'input' });
  });
});
