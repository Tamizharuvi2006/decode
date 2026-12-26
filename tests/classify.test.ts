import { describe, expect, it } from 'vitest';
import { classifyIdentifier, validateIdentifier } from '../src/core';

describe('classification', () => {
  it.each([
    ['u62013mh2023ptc411571', 'CIN'],
    ['AAA-1234', 'LLPIN'],
    ['AAA1234', 'LLPIN'],
    ['123-1234', 'LLPIN'],
    ['X62013MH2023PTC411571', 'CIN'],
    ['U62013MH2023PTC411571X', 'CIN'],
    ['ААА-1234', 'LLPIN'],
    ['hello', 'UNKNOWN'],
    ['ABCDEFGHIJKLMNOPQRSTU', 'UNKNOWN'],
    ['', 'UNKNOWN'],
  ] as const)('classifies %s as %s', (input, expected) => {
    expect(classifyIdentifier(input)).toBe(expected);
  });

  it('reports empty and unrecognized input', () => {
    expect(validateIdentifier('  ').errors[0].code).toBe('EMPTY_INPUT');
    expect(validateIdentifier('hello').errors[0].code).toBe('UNRECOGNIZED_IDENTIFIER');
  });
});
