import { COMPANY_TYPES } from '../data/companyTypes';
import { INDUSTRY_CODES } from '../data/industryCodes';
import { STATE_CODES } from '../data/stateCodes';
import type { ValidationContext, ValidationResult } from '../types/validation';
import { CIN_REGEX, LISTING_STATUS } from './constants';
import { finish, issue, resultFor } from './issues';

export function validateCIN(input: string, context: ValidationContext = {}): ValidationResult {
  const result = resultFor(input, 'CIN');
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

  if (value.length !== 21) {
    add(
      'INVALID_LENGTH',
      'identifier',
      'A CIN must contain exactly 21 characters.',
      '21',
      String(value.length),
    );
    return finish(result);
  }
  if (/[^A-Z0-9]/.test(value)) {
    add('INVALID_CHARACTER', 'identifier', 'A CIN may contain only ASCII letters and digits.');
  }
  const listing = value.slice(0, 1);
  const industryCode = value.slice(1, 6);
  const stateCode = value.slice(6, 8);
  const yearText = value.slice(8, 12);
  const companyTypeCode = value.slice(12, 15);
  const registrationNumber = value.slice(15, 21);

  if (!/^[LU]$/.test(listing)) {
    add(
      'INVALID_LISTING_STATUS',
      'listingStatus',
      'The first character must be L or U.',
      'L or U',
      listing,
    );
  }
  if (!/^[0-9]{5}$/.test(industryCode)) {
    add(
      'INVALID_INDUSTRY_CODE_FORMAT',
      'industryCode',
      'The industry code must contain five digits.',
      '5 digits',
      industryCode,
    );
  }
  if (!/^[A-Z]{2}$/.test(stateCode)) {
    add(
      'INVALID_STATE_CODE_FORMAT',
      'stateCode',
      'The state code must contain two letters.',
      '2 letters',
      stateCode,
    );
  }
  if (!/^[0-9]{4}$/.test(yearText)) {
    add(
      'INVALID_YEAR_FORMAT',
      'incorporationYear',
      'The incorporation year must contain four digits.',
      '4 digits',
      yearText,
    );
  }
  if (!/^[A-Z]{3}$/.test(companyTypeCode)) {
    add(
      'INVALID_COMPANY_TYPE_FORMAT',
      'companyType',
      'The company type must contain three letters.',
      '3 letters',
      companyTypeCode,
    );
  }
  if (!/^[0-9]{6}$/.test(registrationNumber)) {
    add(
      'INVALID_REGISTRATION_NUMBER_FORMAT',
      'registrationNumber',
      'The registration number must contain six digits.',
      '6 digits',
      registrationNumber,
    );
  }
  result.structuralValid = CIN_REGEX.test(value);
  if (!result.structuralValid) return finish(result);

  const year = Number(yearText);
  const currentYear = context.currentYear ?? new Date().getUTCFullYear();
  if (year === 0) {
    add(
      'INVALID_INCORPORATION_YEAR',
      'incorporationYear',
      'The calendar year must be greater than zero.',
      undefined,
      yearText,
    );
  } else if (year > currentYear) {
    add(
      'FUTURE_INCORPORATION_YEAR',
      'incorporationYear',
      'The incorporation year cannot be in the future.',
      String(currentYear),
      yearText,
    );
  }
  const stateName = Object.hasOwn(STATE_CODES, stateCode) ? STATE_CODES[stateCode] : null;
  const companyTypeDescription =
    companyTypeCode !== 'FLC' && Object.hasOwn(COMPANY_TYPES, companyTypeCode)
      ? COMPANY_TYPES[companyTypeCode]
      : null;
  const industryDescription =
    year >= 2008 && Object.hasOwn(INDUSTRY_CODES, industryCode)
      ? INDUSTRY_CODES[industryCode]
      : null;
  if (!stateName) {
    result.warnings.push(
      issue(
        'UNKNOWN_STATE_CODE',
        'stateCode',
        'This state code is not in the local reference list.',
        'warning',
        undefined,
        stateCode,
      ),
    );
  }
  if (!companyTypeDescription && companyTypeCode !== 'FLC') {
    result.warnings.push(
      issue(
        'UNKNOWN_COMPANY_TYPE',
        'companyType',
        'This company type is not in the local reference list.',
        'warning',
        undefined,
        companyTypeCode,
      ),
    );
  }
  if (companyTypeCode === 'FLC') {
    result.warnings.push(
      issue(
        'AMBIGUOUS_COMPANY_TYPE',
        'companyType',
        'Government manuals describe FLC differently. Confirm the company type with MCA.',
        'warning',
      ),
    );
  }
  result.decoded = {
    kind: 'CIN',
    entityType: 'Company',
    listingStatus: LISTING_STATUS[listing as keyof typeof LISTING_STATUS],
    industryCode,
    industryDescription,
    industryCodeScheme: industryDescription ? 'NIC 2008 reference' : null,
    stateCode,
    stateName,
    incorporationYear: year,
    companyTypeCode,
    companyTypeDescription,
    registrationNumber,
  };
  return finish(result);
}
