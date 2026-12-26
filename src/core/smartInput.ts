import { DEFAULT_MAX_CHARACTERS, DEFAULT_MAX_IDENTIFIERS } from './constants';
import { normalizeIdentifier } from './normalize';
import { validateIdentifier } from './validate';

function* tokens(raw: string) {
  const scanner = /[^\s,]+/g;
  function* scan() {
    let match;
    while ((match = scanner.exec(raw))) yield match;
  }
  let line = 1;
  let last = 0;
  for (const match of scan()) {
    const start = match.index;
    const gap = raw.slice(last, start);
    line += gap.match(/\r\n?|\n/g)?.length ?? 0;
    const offset = last === 0 && !gap.includes(',') ? 0 : start;
    let end = start + match[0].length;
    // Look ahead only for a complete spaced LLPIN on the same line.
    if (/^[a-zA-Z]{3}[-‐‑‒–—−]?$/.test(match[0])) {
      const tail =
        match[0].length === 3
          ? /[ \t]*[-‐‑‒–—−][ \t]*[0-9]{4}(?=$|[\s,])/y
          : /[ \t]+[0-9]{4}(?=$|[\s,])/y;
      tail.lastIndex = end;
      if (tail.test(raw)) end = tail.lastIndex;
    }
    scanner.lastIndex = end;
    last = end;
    yield { line, offset, end };
  }
}

export function parseInput(raw: string) {
  const entries = [];
  if (raw.length > DEFAULT_MAX_CHARACTERS)
    return {
      entries: [],
      error: 'Input exceeds 1,000,000 characters. Split it into smaller batches.',
    };
  for (const token of tokens(raw)) {
    if (entries.length === DEFAULT_MAX_IDENTIFIERS)
      return { entries: [], error: 'More than 5,000 identifiers. Split your list and try again.' };
    entries.push(token);
  }
  const final = entries.at(-1);
  if (final && !raw.slice(final.end).includes(',')) final.end = raw.length;
  return { entries, error: '' };
}

function prepare(original: string) {
  const changes: string[] = [];
  let value = normalizeIdentifier(original);
  if (original.trim() !== original) changes.push('Trimmed outer whitespace');
  if (value !== original.trim()) changes.push('Uppercased ASCII letters');
  if (/^[A-Z]{3}[0-9]{4}$/.test(value)) {
    value = value.slice(0, 3) + '-' + value.slice(3);
    changes.push('Inserted hyphen');
  } else if (/^[A-Z]{3}[ \t]*[-‐‑‒–—−][ \t]*[0-9]{4}$/.test(value)) {
    if (/[ \t]/.test(value)) changes.push('Removed separator spacing');
    if (!value.includes('-')) changes.push('Normalized dash');
    value = value.slice(0, 3) + '-' + value.slice(-4);
  }
  return { value, changes };
}

export function decodeInput(raw: string) {
  const parsed = parseInput(raw);
  const counts = { valid: 0, invalid: 0, uncertain: 0 };
  const seen = new Map<string, number>();
  const results = parsed.entries.map(({ line, offset, end }, index) => {
    const original = raw.slice(offset, end);
    const { value, changes } = prepare(original);
    const result = validateIdentifier(value);
    counts[result.status]++;
    const duplicate = seen.get(value);
    if (!duplicate) seen.set(value, index + 1);
    return { original, line, offset, end, changes, result, duplicate, number: index + 1 };
  });
  return { raw, results, counts, error: parsed.error };
}
export type Entry = ReturnType<typeof decodeInput>['results'][number];
