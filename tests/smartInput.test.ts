import { it, expect } from 'vitest';
import { decodeInput } from '../src/core/smartInput';
import { validateIdentifier } from '../src/core';

it.each([' ', ',', '\n', '\r\n', '\t', ' ,,\n\t '])('handles mixed types with %j', (separator) => {
  const batch = decodeInput(['L17110MH1973PLC019786', 'AAA1234', 'bbb-5678'].join(separator));
  expect(batch.results.map((x) => x.result.normalizedInput)).toEqual([
    'L17110MH1973PLC019786',
    'AAA-1234',
    'BBB-5678',
  ]);
  expect(batch.counts.valid).toBe(3);
});
it.each(['AAA - 1234', 'AAA–1234', 'AAA — 1234', 'AAA- 1234', 'aaa1234'])(
  'formats %s only through smart input',
  (input) => {
    expect(validateIdentifier(input).status).toBe('invalid');
    expect(decodeInput(input).results[0].result.normalizedInput).toBe('AAA-1234');
  },
);
it('tracks provenance and duplicates', () => {
  const raw = '  aaa1234,\r\n AAA – 1234';
  const [a, b] = decodeInput(raw).results;
  expect(a.changes).toEqual([
    'Trimmed outer whitespace',
    'Uppercased ASCII letters',
    'Inserted hyphen',
  ]);
  expect(b).toMatchObject({
    duplicate: 1,
    line: 2,
    offset: 13,
    original: 'AAA – 1234',
    changes: ['Removed separator spacing', 'Normalized dash'],
  });
  expect(raw.slice(b.offset, b.end)).toBe(b.original);
});
it('retains ambiguous and unsafe tokens', () => {
  const inputs = ['AAA-12O4', 'АAA-1234', 'AAA1234BBB5678', 'AAA_1234', 'AAA-1I5S', '?'];
  const batch = decodeInput(inputs.join(' '));
  expect(batch.results.map((x) => x.result.normalizedInput)).toEqual(inputs);
  expect(batch.counts.invalid).toBe(6);
});
it('counts each status', () => {
  expect(decodeInput('AAA1234 AAA-12O4 U62013ZZ2023PTC411571').counts).toEqual({
    valid: 1,
    invalid: 1,
    uncertain: 1,
  });
});
it('checks raw length before trimming', () => {
  expect(decodeInput(' '.repeat(1000001)).error).toBeTruthy();
  expect(decodeInput(' '.repeat(999992) + 'AAA-1234').counts.valid).toBe(1);
});
it('accepts a full batch and rejects overflow atomically', () => {
  const list = 'aaa1234,'.repeat(5000);
  expect(decodeInput(list).counts.valid).toBe(5000);
  expect(decodeInput(list + 'bad').results).toEqual([]);
  expect(decodeInput(list + 'bad').error).toBeTruthy();
});
