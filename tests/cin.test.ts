import { describe, expect, it, vi } from 'vitest';
import { validateCIN, validateIdentifier } from '../src/core';

describe('CIN validation', () => {
  it('decodes the supplied example without registry verification', () => {
    const result = validateCIN(' u62013mh2023ptc411571 ', { currentYear: 2026 });
    expect(result).toMatchObject({
      originalInput: ' u62013mh2023ptc411571 ',
      normalizedInput: 'U62013MH2023PTC411571',
      identifierType: 'CIN',
      status: 'valid',
      structuralValid: true,
      registryVerification: 'not_checked',
      decoded: {
        kind: 'CIN',
        entityType: 'Company',
        listingStatus: 'Unlisted',
        industryCode: '62013',
        industryDescription: 'Software support and maintenance',
        stateCode: 'MH',
        stateName: 'Maharashtra',
        incorporationYear: 2023,
        companyTypeCode: 'PTC',
        companyTypeDescription: 'Private limited company',
        registrationNumber: '411571',
      },
    });
  });

  it('preserves leading zeros without penalising an optional industry description', () => {
    const result = validateCIN('L17110MH1973PLC019786', { currentYear: 2026 });
    expect(result.structuralValid).toBe(true);
    expect(result.status).toBe('valid');
    expect(result.decoded).toMatchObject({
      listingStatus: 'Listed',
      industryCode: '17110',
      industryDescription: null,
      incorporationYear: 1973,
      registrationNumber: '019786',
    });
    expect(result.warnings).toEqual([]);
    expect(result.decoded).toMatchObject({ industryCodeScheme: null });
  });

  it.each([
    ['U62013', 'INVALID_LENGTH'],
    ['X62013MH2023PTC411571', 'INVALID_LISTING_STATUS'],
    ['U62A13MH2023PTC411571', 'INVALID_INDUSTRY_CODE_FORMAT'],
    ['U62013M12023PTC411571', 'INVALID_STATE_CODE_FORMAT'],
    ['U62013MH20A3PTC411571', 'INVALID_YEAR_FORMAT'],
    ['U62013MH20231TC411571', 'INVALID_COMPANY_TYPE_FORMAT'],
    ['U62013MH2023PTC41A571', 'INVALID_REGISTRATION_NUMBER_FORMAT'],
    ['U62013MH2023PTC41157 ', 'INVALID_LENGTH'],
    ['U62013MH2023PTC41 571', 'INVALID_CHARACTER'],
    ['U62013MH2023PTC41!571', 'INVALID_CHARACTER'],
    ['U62013MH2023PTC４11571', 'INVALID_CHARACTER'],
    ['U62013MH2023PTC41157Ｏ', 'INVALID_CHARACTER'],
    ['U62013MH2027PTC411571', 'FUTURE_INCORPORATION_YEAR'],
    ['U62013MH0000PTC411571', 'INVALID_INCORPORATION_YEAR'],
  ])('rejects %s with %s', (input, code) => {
    const result = validateCIN(input, { currentYear: 2026 });
    expect(result.status).toBe('invalid');
    expect(result.errors.map((item) => item.code)).toContain(code);
  });

  it('reports independent errors without decoding malformed segments', () => {
    const result = validateCIN('X62A13M1202X1TC41A571');
    expect(result.errors.map((item) => item.code)).toEqual([
      'INVALID_LISTING_STATUS',
      'INVALID_INDUSTRY_CODE_FORMAT',
      'INVALID_STATE_CODE_FORMAT',
      'INVALID_YEAR_FORMAT',
      'INVALID_COMPANY_TYPE_FORMAT',
      'INVALID_REGISTRATION_NUMBER_FORMAT',
    ]);
    expect(result.decoded).toBeNull();
  });

  it('warns about unknown codes instead of rejecting them', () => {
    const result = validateCIN('U62013ZZ2023XYZ000001', { currentYear: 2026 });
    expect(result.status).toBe('uncertain');
    expect(result.errors).toEqual([]);
    expect(result.warnings.map((item) => item.code)).toEqual([
      'UNKNOWN_STATE_CODE',
      'UNKNOWN_COMPANY_TYPE',
    ]);
    expect(result.decoded).toMatchObject({
      stateName: null,
      companyTypeDescription: null,
      registrationNumber: '000001',
    });
  });

  it('does not impose an arbitrary historical cutoff or ban zero serials', () => {
    const result = validateCIN('U62013MH0001PTC000000', { currentYear: 2026 });
    expect(result.status).toBe('valid');
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.decoded).toMatchObject({
      incorporationYear: 1,
      registrationNumber: '000000',
      industryDescription: null,
    });
  });

  it('flags historical industry labels and conflicting company type labels', () => {
    const result = validateCIN('U62013MH1973FLC000001', { currentYear: 2026 });
    expect(result.status).toBe('uncertain');
    expect(result.warnings.map((item) => item.code)).toEqual(['AMBIGUOUS_COMPANY_TYPE']);
    expect(result.decoded).toMatchObject({
      industryCodeScheme: null,
      companyTypeDescription: null,
    });
  });

  it('recognises the documented historical Telangana code', () => {
    const result = validateCIN('U62013TG2020PTC000001', { currentYear: 2026 });
    expect(result.decoded).toMatchObject({ stateName: 'Telangana (historical code)' });
  });

  it('does not make network requests', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      validateIdentifier('U62013MH2023PTC411571');
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
