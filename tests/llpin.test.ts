import { describe, expect, it } from 'vitest';
import { validateLLPIN } from '../src/core';

describe('LLPIN validation', () => {
  it('decodes only the available fields', () => {
    expect(validateLLPIN(' aaa-0012 ')).toMatchObject({
      normalizedInput: 'AAA-0012',
      status: 'valid',
      structuralValid: true,
      registryVerification: 'not_checked',
      decoded: {
        kind: 'LLPIN',
        entityType: 'Limited Liability Partnership',
        jurisdiction: 'not_determined',
        prefix: 'AAA',
        serialNumber: '0012',
        state: null,
        incorporationYear: null,
        industry: null,
        companyName: null,
        listingStatus: 'not_applicable',
      },
    });
  });

  it.each([
    ['AAA1234', 'INVALID_LLPIN_SEPARATOR'],
    ['AAAA-1234', 'INVALID_LLPIN_PREFIX'],
    ['AA-1234', 'INVALID_LLPIN_PREFIX'],
    ['AAA-123', 'INVALID_LLPIN_SERIAL'],
    ['AAA-12345', 'INVALID_LLPIN_SERIAL'],
    ['123-1234', 'INVALID_LLPIN_PREFIX'],
    ['AAA-12A4', 'INVALID_LLPIN_SERIAL'],
    ['AA--1234', 'INVALID_LLPIN_PREFIX'],
    ['AAA--1234', 'INVALID_LLPIN_SEPARATOR'],
    ['AA A-1234', 'INVALID_CHARACTER'],
    ['AAA-１２３４', 'INVALID_CHARACTER'],
    ['AАA-1234', 'INVALID_CHARACTER'],
    ['AAA-12!4', 'INVALID_CHARACTER'],
  ])('rejects %s with %s', (input, code) => {
    const result = validateLLPIN(input);
    expect(result.status).toBe('invalid');
    expect(result.structuralValid).toBe(false);
    expect(result.errors.map((item) => item.code)).toContain(code);
    expect(result.decoded).toBeNull();
  });
});
