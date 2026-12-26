import { arch, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { validateBatch } from '../src/core';

describe('batch validation', () => {
  it.each(['', ' \t\r\n \n'])('handles empty input %j', (input) => {
    expect(validateBatch(input)).toMatchObject({
      total: 0,
      valid: 0,
      invalid: 0,
      uncertain: 0,
      results: [],
      batchIssues: [],
    });
  });

  it('preserves order, line numbers and duplicates across line endings', () => {
    const batch = validateBatch(
      ' u62013mh2023ptc411571 \r\n\r\nAAA-1234\nINVALID\r\naaa-1234\rL17110MH1973PLC019786',
      { currentYear: 2026 },
    );
    expect(batch).toMatchObject({
      total: 5,
      valid: 4,
      invalid: 1,
      uncertain: 0,
      cinCount: 2,
      llpinCount: 2,
      unknownCount: 1,
      duplicateCount: 1,
      batchIssues: [],
    });
    expect(batch.results.map((result) => result.lineNumber)).toEqual([1, 3, 4, 5, 6]);
    expect(batch.results.map((result) => result.normalizedInput)).toEqual([
      'U62013MH2023PTC411571',
      'AAA-1234',
      'INVALID',
      'AAA-1234',
      'L17110MH1973PLC019786',
    ]);
    expect(batch.results[0].originalInput).toBe(' u62013mh2023ptc411571 ');
    expect(batch.results[3].duplicateOfLine).toBe(3);
  });

  it('counts every repeat after the first without dropping entries', () => {
    const batch = validateBatch('bad\nBAD\n bad \n');
    expect(batch.total).toBe(3);
    expect(batch.duplicateCount).toBe(2);
  });

  it('accepts the exact character and identifier limits', () => {
    expect(
      validateBatch('AAA-1234\nBBB-1234', { maxCharacters: 17, maxIdentifiers: 2 }).total,
    ).toBe(2);
  });

  it('rejects over-limit batches without truncating', () => {
    const characters = validateBatch('AAA-1234', { maxCharacters: 7 });
    const identifiers = validateBatch('AAA-1234\nBBB-1234', { maxIdentifiers: 1 });
    expect(characters.results).toEqual([]);
    expect(characters.batchIssues[0]).toMatchObject({
      code: 'INPUT_LIMIT_EXCEEDED',
      field: 'input',
    });
    expect(identifiers.results).toEqual([]);
    expect(identifiers.batchIssues[0]).toMatchObject({
      code: 'INPUT_LIMIT_EXCEEDED',
      field: 'identifiers',
    });
  });

  it('rejects invalid configuration', () => {
    expect(() => validateBatch('', { maxIdentifiers: -1 })).toThrow(RangeError);
    expect(() => validateBatch('', { maxCharacters: 1.5 })).toThrow(RangeError);
  });

  it('processes 5,000 synthetic identifiers and reports elapsed time', () => {
    const input = Array.from({ length: 5000 }, (_, index) =>
      index % 2 === 0
        ? 'U62013MH2023PTC' + String(index).padStart(6, '0')
        : 'AAA-' + String(index).padStart(4, '0'),
    ).join('\n');
    const start = performance.now();
    const batch = validateBatch(input, { currentYear: 2026 });
    const elapsed = performance.now() - start;
    console.info(
      'Batch benchmark: 5000 identifiers, ' +
        elapsed.toFixed(2) +
        ' ms, ' +
        platform() +
        ' ' +
        release() +
        ' ' +
        arch() +
        ', Node ' +
        process.version,
    );
    expect(batch.total).toBe(5000);
    expect(batch.valid).toBe(5000);
    expect(batch.cinCount).toBe(2500);
    expect(batch.llpinCount).toBe(2500);
    expect(batch.duplicateCount).toBe(0);
    expect(validateBatch(input + '\nZZZ-9999').batchIssues[0].code).toBe('INPUT_LIMIT_EXCEEDED');
  });
});
