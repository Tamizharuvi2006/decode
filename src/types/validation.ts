export type IdentifierType = 'CIN' | 'LLPIN' | 'UNKNOWN';
export type ValidationStatus = 'valid' | 'invalid' | 'uncertain';
export type RegistryVerificationStatus = 'not_checked';

export interface ValidationIssue {
  code: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
  expected?: string;
  actual?: string;
}

export interface DecodedCIN {
  kind: 'CIN';
  entityType: 'Company';
  listingStatus: 'Listed' | 'Unlisted';
  industryCode: string;
  industryDescription: string | null;
  industryCodeScheme: 'NIC 2008 reference' | null;
  stateCode: string;
  stateName: string | null;
  incorporationYear: number;
  companyTypeCode: string;
  companyTypeDescription: string | null;
  registrationNumber: string;
}

export interface DecodedLLPIN {
  kind: 'LLPIN';
  entityType: 'Limited Liability Partnership';
  jurisdiction: 'not_determined';
  prefix: string;
  serialNumber: string;
  state: null;
  incorporationYear: null;
  industry: null;
  companyName: null;
  listingStatus: 'not_applicable';
}

export interface ValidationResult {
  originalInput: string;
  normalizedInput: string;
  identifierType: IdentifierType;
  status: ValidationStatus;
  structuralValid: boolean;
  lineNumber?: number;
  duplicateOfLine?: number;
  decoded: DecodedCIN | DecodedLLPIN | null;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  registryVerification: RegistryVerificationStatus;
}

export interface ValidationContext {
  currentYear?: number;
}

export interface BatchOptions extends ValidationContext {
  maxIdentifiers?: number;
  maxCharacters?: number;
}

export interface BatchValidationResult {
  total: number;
  valid: number;
  invalid: number;
  uncertain: number;
  cinCount: number;
  llpinCount: number;
  unknownCount: number;
  duplicateCount: number;
  results: ValidationResult[];
  batchIssues: ValidationIssue[];
}
