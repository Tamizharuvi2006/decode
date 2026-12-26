import type { BatchOptions, BatchValidationResult } from '../types/validation';
import { DEFAULT_MAX_CHARACTERS, DEFAULT_MAX_IDENTIFIERS } from './constants';
import { issue } from './issues';
import { normalizeIdentifier } from './normalize';
import { validateIdentifier } from './validate';

export function validateBatch(input: string, options: BatchOptions = {}): BatchValidationResult {
  const maxIdentifiers = options.maxIdentifiers ?? DEFAULT_MAX_IDENTIFIERS;
  const maxCharacters = options.maxCharacters ?? DEFAULT_MAX_CHARACTERS;
  if (
    !Number.isSafeInteger(maxIdentifiers) ||
    maxIdentifiers < 0 ||
    !Number.isSafeInteger(maxCharacters) ||
    maxCharacters < 0
  ) {
    throw new RangeError('Batch limits must be non-negative safe integers.');
  }
  const batch: BatchValidationResult = {
    total: 0,
    valid: 0,
    invalid: 0,
    uncertain: 0,
    cinCount: 0,
    llpinCount: 0,
    unknownCount: 0,
    duplicateCount: 0,
    results: [],
    batchIssues: [],
  };
  if (input.length > maxCharacters) {
    batch.batchIssues.push(
      issue(
        'INPUT_LIMIT_EXCEEDED',
        'input',
        'The batch exceeds the character limit.',
        'error',
        String(maxCharacters),
        String(input.length),
      ),
    );
    return batch;
  }
  const lines = input.split(/\r\n|\n|\r/);
  let count = 0;
  for (const line of lines) {
    if (line.trim()) count++;
  }
  if (count > maxIdentifiers) {
    batch.batchIssues.push(
      issue(
        'INPUT_LIMIT_EXCEEDED',
        'identifiers',
        'The batch exceeds the identifier limit.',
        'error',
        String(maxIdentifiers),
        String(count),
      ),
    );
    return batch;
  }
  const seen = new Map<string, number>();
  const context = { currentYear: options.currentYear ?? new Date().getUTCFullYear() };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const normalized = normalizeIdentifier(line);
    if (!normalized) continue;
    const firstLine = seen.get(normalized);
    const result = validateIdentifier(line, context);
    result.lineNumber = index + 1;
    if (firstLine !== undefined) {
      batch.duplicateCount++;
      result.duplicateOfLine = firstLine;
    } else {
      seen.set(normalized, index + 1);
    }
    batch.results.push(result);
    batch.total++;
    batch[result.status]++;
    if (result.identifierType === 'CIN') batch.cinCount++;
    else if (result.identifierType === 'LLPIN') batch.llpinCount++;
    else batch.unknownCount++;
  }
  return batch;
}
