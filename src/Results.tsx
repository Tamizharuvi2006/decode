import { CompanyIntelligence } from './features/company-intelligence/CompanyIntelligence';
import { useRef, useState, type ReactNode } from 'react';
import { autoCompanyLookup, companyLookupAvailable } from './features/company-intelligence/lookupPolicy';
import type { Entry } from './core/smartInput';
import type { ValidationResult } from './core';

const labels = { valid: 'Valid format', invalid: 'Invalid', uncertain: 'Needs review' };
const cin = [
  [
    'listingStatus',
    1,
    'Listing',
    'The listing classification recorded in the CIN. L means listed and U means unlisted.',
  ],
  [
    'industryCode',
    5,
    'Industry',
    'The business activity code. Historical classifications can differ from the NIC 2008 reference.',
  ],
  [
    'stateCode',
    2,
    'State',
    'The encoded jurisdiction may differ from the current registered office.',
  ],
  ['incorporationYear', 4, 'Year', 'The calendar year of incorporation.'],
  ['companyType', 3, 'Type', 'The company classification or ownership code.'],
  [
    'registrationNumber',
    6,
    'Registration',
    'The number assigned by the Registrar of Companies, including leading zeros.',
  ],
] as const;
const llp = [
  ['prefix', 3, 'Prefix', 'Three letters form the alphabetical prefix.'],
  ['separator', 1, 'Separator', 'A standard hyphen separates the prefix and serial.'],
  ['serialNumber', 4, 'Serial', 'Four digits form the serial number. Leading zeros matter.'],
] as const;

export function Anatomy({ result }: { result: ValidationResult }) {
  const company = result.identifierType === 'CIN';
  const value = result.normalizedInput;
  const issues = [...result.errors, ...result.warnings];
  const [active, select] = useState(0);
  const data = result.decoded;
  const meanings =
    data?.kind === 'CIN'
      ? [
          data.listingStatus,
          data.industryDescription,
          data.stateName,
          data.incorporationYear,
          data.companyTypeDescription,
          data.registrationNumber,
        ]
      : [];
  const fields = company ? cin : llp;
  const segments = fields.map(([field, size, label, help], index) => {
    const start = fields.slice(0, index).reduce((sum, item) => sum + item[1], 0);
    return {
      field,
      label,
      help,
      start,
      end: start + size,
      code: value.slice(start, start + size),
      issue: issues.find((item) => item.field === field),
    };
  });
  if (
    result.identifierType === 'UNKNOWN' ||
    value.length !== segments.at(-1)?.end ||
    (!company && !data && !/^[A-Z0-9]{3}-[A-Z0-9]{4}$/.test(value)) ||
    (company && !data && !issues.some((item) => item.field !== 'identifier'))
  )
    return null;
  const selected = segments[active];
  return (
    <>
      <h3>Identifier anatomy</h3>
      <p className="instruction">Select a segment to understand its meaning.</p>
      <div className="sequence" aria-label={value}>
        {segments.map((segment, i) => (
          <span key={segment.field} className={active === i ? 'selected' : undefined}>
            {segment.code}
          </span>
        ))}
      </div>
      <div className="segments">
        {segments.map(({ field, label, code, issue }, i) => (
          <button
            type="button"
            key={field}
            aria-pressed={active === i}
            onClick={() => select(i)}
            className={issue?.severity}
          >
            <strong>{code}</strong>
            {label}
            {issue && (issue.severity === 'error' ? ' ×' : ' !')}
          </button>
        ))}
      </div>
      <div className="explanation" aria-live="polite">
        <b>
          {selected.label} · <code>{selected.code}</code>
        </b>{' '}
        ·{' '}
        {selected.start + 1 === selected.end
          ? 'Character ' + selected.end
          : 'Characters ' + (selected.start + 1) + '–' + selected.end}
        <p>
          {selected.issue?.message ?? (meanings[active] && <strong>{meanings[active]} · </strong>)}{' '}
          {selected.help}
        </p>
      </div>
    </>
  );
}

function Detail({ entry, automatic, summary }: { entry: Entry; automatic: boolean; summary?: ReactNode }) {
  const { result, original, changes } = entry;
  const d = result.decoded;
  const fields =
    d?.kind === 'CIN'
      ? {
          'Listing status': d.listingStatus,
          State: d.stateName ?? d.stateCode + ' (unknown)',
          'Incorporation year': result.errors.length ? 'Check year in input' : d.incorporationYear,
          'Company type': d.companyTypeDescription ?? d.companyTypeCode + ' (needs review)',
          'Industry code': d.industryCode,
          'Registration number': d.registrationNumber,
          ...(d.industryDescription ? { 'NIC 2008 reference': d.industryDescription } : {}),
        }
      : d
        ? {
            Prefix: d.prefix,
            'Serial number': d.serialNumber,
            State: 'Not encoded',
            'Incorporation year': 'Not encoded',
            'Listing status': 'Not applicable',
            Jurisdiction: 'Not determined',
          }
        : {};
  return (
    <div className="detail">
      {!companyLookupAvailable && summary}
      {companyLookupAvailable && result.structuralValid && result.status !== 'invalid' && result.identifierType !== 'UNKNOWN' && (
        <CompanyIntelligence key={result.normalizedInput} identifier={result.normalizedInput} automatic={automatic} summary={summary} />
      )}
      {changes.length > 0 && (
        <details>
          <summary>Formatting adjusted</summary>
          <pre>Original · {original}</pre>
          Normalized · <code>{result.normalizedInput}</code>
          <p>{changes.join(' · ')}</p>
        </details>
      )}
      {result.status === 'invalid' && changes.length === 0 && (
        <details>
          <summary>Original input</summary>
          <pre>{original}</pre>
        </details>
      )}
      {[...result.errors, ...result.warnings].map((item) => (
        <p className={item.severity} key={item.code}>
          {item.message} {item.expected && 'Expected ' + item.expected}
        </p>
      ))}
      {result.status === 'invalid' && (
        <p>
          Format examples ·{' '}
          {result.identifierType === 'LLPIN'
            ? 'AAA-1234'
            : result.identifierType === 'CIN'
              ? 'U62013MH2023PTC411571'
              : 'U62013MH2023PTC411571 or AAA-1234'}
        </p>
      )}
      <Anatomy result={result} />
      {d && (
        <dl>
          {Object.entries(fields).map(([key, val]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{val}</dd>
            </div>
          ))}
        </dl>
      )}
      {d?.kind === 'LLPIN' && (
        <p>
          The prefix and serial reveal neither the name nor the domestic or foreign status of the
          LLP.
        </p>
      )}
    </div>
  );
}

export function Results({ rows }: { rows: Entry[] }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [open, expand] = useState<number>();
  const firstRow = useRef<HTMLButtonElement>(null);
  function changePage(destination: number) {
    expand(undefined);
    setPage(destination);
    requestAnimationFrame(() => {
      firstRow.current?.focus({ preventScroll: true });
      firstRow.current?.scrollIntoView({ block: 'start' });
    });
  }
  const needle = query.trim().toUpperCase();
  const matches = rows.filter(
    ({ result, original }) =>
      (filter === 'all' || result.status === filter) &&
      (result.normalizedInput.includes(needle) || original.toUpperCase().includes(needle)),
  );
  const bulk = rows.length > 1;
  function reset() {
    setPage(0);
    expand(undefined);
  }
  return (
    <>
      {bulk && (
        <div className="controls">
          <input
            type="search"
            aria-label="Search identifiers"
            placeholder="Search identifiers"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
          <select
            aria-label="Filter by status"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              reset();
            }}
          >
            <option value="all">All statuses</option>
            {Object.entries(labels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <span role="status">
            {matches.length} of {rows.length} results
          </span>
        </div>
      )}
      {!matches.length && (
        <button
          onClick={() => {
            setQuery('');
            setFilter('all');
            reset();
          }}
        >
          Clear filters
        </button>
      )}
      {matches.slice(page * 25, page * 25 + 25).map((entry) => {
        const { number, result, duplicate, line } = entry;
        const visible = !bulk || open === number;
        const canLookup = result.structuralValid && result.status !== 'invalid' && result.identifierType !== 'UNKNOWN';
        const title = (
          <>
            <span>
              <code>
                {bulk ? result.normalizedInput.slice(0, 60) : result.normalizedInput}
                {bulk && result.normalizedInput.length > 60 ? '…' : ''}
              </code>
              <small>
                {result.decoded?.entityType ?? result.identifierType}{' '}
                {bulk && ' · Line ' + line + ' · #' + number}
                {duplicate && ' · Repeat of #' + duplicate}
                {bulk && entry.changes.length > 0 && ' · Formatting adjusted'}
              </small>
            </span>
            <b className={result.status}>{labels[result.status]}</b>
          </>
        );
        return (
          <article key={number}>
            {bulk ? (
              <button
                className="row"
                ref={entry === matches[page * 25] ? firstRow : undefined}
                aria-expanded={visible}
                onClick={() => expand(visible ? undefined : number)}
              >
                {title}
                <span aria-hidden="true">{visible ? '−' : '+'}</span>
              </button>
            ) : !canLookup ? (
              <div className="row">{title}</div>
            ) : null}
            {visible && <Detail entry={entry} automatic={!bulk && autoCompanyLookup}
              summary={!bulk && canLookup ? <div className="row">{title}</div> : undefined} />}
          </article>
        );
      })}
      {matches.length > 25 && (
        <nav aria-label="Pages">
          <button disabled={!page} onClick={() => changePage(page - 1)}>
            Previous
          </button>
          Page {page + 1} of {Math.ceil(matches.length / 25)}
          <button disabled={(page + 1) * 25 >= matches.length} onClick={() => changePage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </>
  );
}
