import type { CompanyProfile } from './types';
import { formatRupees } from './format';
import { STATE_CODES } from '../../data/stateCodes';

const resource = 'https://data.gov.in/resource/registrars-companies-roc-wise-company-master-data';

export function readableDate(value?: string) {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (!match) return undefined;
  const date = new Date(match[1] + '-' + match[2] + '-' + match[3] + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== match[0].slice(0, 10)) return undefined;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(date);
}

function displayName(name: string) {
  if (name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/\b[a-z]+\b/g, word =>
    ['llp', 'it', 'of', 'and'].includes(word)
      ? (word === 'llp' || word === 'it' ? word.toUpperCase() : word)
      : word === 'filesure' ? 'FileSure' : word[0].toUpperCase() + word.slice(1));
}

export function CompanyProfileView({ profile: p, detailsOnly = false }: {
  profile: CompanyProfile; detailsOnly?: boolean;
}) {
  const state = p.state ? (STATE_CODES[p.state.toUpperCase()] ?? p.state) : undefined;
  const meta = [p.companyClass ? p.companyClass + ' company' : undefined, p.listing, state]
    .filter(Boolean).join(' · ');
  const groups: [string, string, [string, string | undefined][]][] = [
    ['registration', 'Registration information', [
      ['Entity type', p.kind === 'LLPIN' ? 'LLP' : 'Company'],
      ['Reported dataset status', p.status], ['Jurisdiction', p.jurisdiction],
      ['Incorporated', readableDate(p.incorporationDate)], ['Registrar', p.registrar],
      ['State', state], ['Industry', p.industry], ['Category', p.category],
      ['Subcategory', p.subcategory], ['Class', p.companyClass], ['Listing', p.listing],
    ]],
    ['capital', 'Capital information', [
      ['Authorized capital', formatRupees(p.authorizedCapital)],
      ['Paid-up capital', formatRupees(p.paidUpCapital)],
    ]],
    ['office', 'Registered office', [['Address', p.address]]],
  ];
  return <div className="company-profile">
    {!detailsOnly && <>
      <div className="profile-heading">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none"
          stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18M5 21V5l9-3v19M14 8h5v13M8 8h3M8 12h3M8 16h3M17 12h1M17 16h1"/>
        </svg>
        <div><h4>{displayName(p.name)}</h4><code>{p.identifier}</code></div>
      </div>
      {p.status && <div className="profile-status">
        <span className={'status-pill ' + (p.status.toLowerCase() === 'active' ? 'status-active' : '')}>{p.status}</span>
        <span>Reported dataset status</span>
      </div>}
      {meta && <p className="profile-meta">{meta}</p>}
    </>}
    {groups.map(([key, title, fields]) => {
      const available = fields.filter(([, value]) => !!value);
      return available.length ? <section className={'profile-group profile-' + key} key={key}>
        <h5>{title}</h5>
        <dl>{available.map(([label, value]) => <div key={label}>
          <dt>{label}</dt>
          <dd className={key === 'capital' ? (value!.length > 22 ? 'capital-amount long-amount' : 'capital-amount') : undefined}>
            {value}
          </dd>
        </div>)}</dl>
      </section> : null;
    })}
    <section className="profile-source">
      <h5>Government data source</h5>
      <p><a href={resource}>Ministry of Corporate Affairs · OGD India</a></p>
      <p>{p.datasetUpdated && 'Dataset updated · ' + (readableDate(p.datasetUpdated) ?? 'Unknown')}
        {' · '}Retrieved · {readableDate(p.retrievedAt) ?? 'Unknown'}</p>
      <p>Company information is sourced from a government dataset and may not reflect current registration status.</p>
      <p><a href="https://data.gov.in/Godl">GODL-India</a> · MCA and OGD India do not endorse this application.</p>
    </section>
  </div>;
}
