import type { ValidationContext, ValidationResult } from '../types/validation';
import { classifyIdentifier } from './classify';
import { validateCIN } from './cin';
import { finish, issue, resultFor } from './issues';
import { validateLLPIN } from './llpin';

export function validateIdentifier(
  input: string,
  context: ValidationContext = {},
): ValidationResult {
  const type = classifyIdentifier(input);
  if (type === 'CIN') return validateCIN(input, context);
  if (type === 'LLPIN') return validateLLPIN(input);
  const result = resultFor(input, 'UNKNOWN');
  result.errors.push(
    result.normalizedInput
      ? issue(
          'UNRECOGNIZED_IDENTIFIER',
          'identifier',
          'The input does not match a recognisable CIN or LLPIN shape.',
        )
      : issue('EMPTY_INPUT', 'identifier', 'Enter a CIN or LLPIN.'),
  );
  return finish(result);
}
