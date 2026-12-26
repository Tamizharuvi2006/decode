import { describe, expect, it } from 'vitest';
import { normalizeIdentifier } from '../src/core';

describe('normalization', () => {
  it('trims and uppercases ASCII letters', () => {
    expect(normalizeIdentifier('  u62013mH2023ptc411571\t')).toBe('U62013MH2023PTC411571');
  });

  it('preserves internal characters and Unicode lookalikes', () => {
    expect(normalizeIdentifier(' a b-０ıß ')).toBe('A B-０ıß');
    expect(normalizeIdentifier('aaa-00o1')).toBe('AAA-00O1');
  });
});
