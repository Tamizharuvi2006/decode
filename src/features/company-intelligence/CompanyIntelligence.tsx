import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LookupResponse } from './types';
import { CompanyProfileView, readableDate } from './CompanyProfile';
import { formatCountdown, lookupMessages, remainingSeconds } from './lookupPolicy';
import { STATE_CODES } from '../../data/stateCodes';
import './intelligence.css';

function ClockIcon() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
  </svg>;
}

export function CompanyIntelligence({ identifier, automatic = false, summary }: {
  identifier: string; automatic?: boolean; summary?: ReactNode;
}) {
  const [state, setState] = useState<LookupResponse | 'loading' | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  const lookup = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState('loading');
    setExpanded(false);
    try {
      const response = await fetch('/api/company-lookup', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identifier }), signal: controller.signal,
      });
      const data = await response.json() as LookupResponse;
      if (!controller.signal.aborted) {
        if (data && data.ok === false && data.retryAt !== undefined && !remainingSeconds(data.retryAt, Date.now())) delete data.retryAt;
        if (data && ((data.ok === true && data.profile?.identifier === identifier && typeof data.profile.name === 'string' && data.profile.name.trim()) ||
          (data.ok === false && Object.hasOwn(lookupMessages, data.error)))) setState(data);
        else setState({ ok: false, error: 'unexpected' });
      }
    } catch {
      if (!controller.signal.aborted) setState({ ok: false, error: 'unavailable' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [identifier]);

  useEffect(() => {
    // Deferring prevents Strict Mode's development effect replay from sending two requests.
    const timer = automatic ? window.setTimeout(() => { void lookup(); }, 0) : undefined;
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [automatic, lookup]);

  const retryAt = state && state !== 'loading' && !state.ok ? state.retryAt : undefined;
  const seconds = remainingSeconds(retryAt, now);
  useEffect(() => {
    if (!retryAt || remainingSeconds(retryAt, Date.now()) === 0) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (!remainingSeconds(retryAt, current)) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  if (state && state !== 'loading' && state.ok) {
    const p = state.profile;
    const year = readableDate(p.incorporationDate) ? p.incorporationDate?.slice(0, 4) : undefined;
    const fields = [
      ['Listing', p.listing], ['State', p.state && (STATE_CODES[p.state.toUpperCase()] ?? p.state)], ['Incorporation', year],
      [p.kind === 'LLPIN' ? 'Entity type' : 'Company type', p.kind === 'LLPIN' ? 'LLP' : p.companyClass],
    ].filter((field): field is [string, string] => Boolean(field[1]));
    return <section className="intelligence lookup-result" aria-label="Company Intelligence">
      <p className="mobile-profile-label" aria-hidden="true">Company Intelligence</p>
      <h3 className="registered-name">{p.name}</h3>
      <code>{p.identifier}</code>
      {p.status && <div className="mobile-profile-status">
        <span className={'status-pill ' + (p.status.toLowerCase() === 'active' ? 'status-active' : '')}>{p.status}</span>
        <span>Reported dataset status</span>
      </div>}
      <p className="match-status">Valid {p.kind} format · Matching dataset record found</p>
      {fields.length > 0 && <dl className="lookup-fields">{fields.map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Hide company profile' : 'View full company profile'}
      </button>
      <p className="source-note">Company name sourced from MCA / OGD dataset. Information may be historical.</p>
      {expanded && <CompanyProfileView profile={p} detailsOnly />}
    </section>;
  }

  const failure = state && state !== 'loading' && !state.ok ? state : null;
  const retryable = failure && (!['invalid', 'not_found', 'configuration', 'budget_exhausted', 'rate_limited'].includes(failure.error) || (['rate_limited', 'budget_exhausted'].includes(failure.error) && Boolean(retryAt)));
  return <>
    {summary}
    <section className="intelligence" aria-label="Company Intelligence">
      <h3>Company Intelligence</h3>
      {!state && <>
        <p>Retrieve the matching government dataset profile. Only this identifier is sent to our lookup service.</p>
        <button type="button" onClick={() => void lookup()}>Find company name</button>
      </>}
      {state === 'loading' && <p role="status">Loading company details…</p>}
      {failure && <div className="lookup-notice" role="status">
        <ClockIcon/>
        <div>
          <p>{lookupMessages[failure.error]}</p>
          <p>Identifier validation remains fully available.</p>
          {seconds > 0 && <p>Retry available in {formatCountdown(seconds)}.</p>}
          {retryable && <button type="button" disabled={seconds > 0} onClick={() => void lookup()}>Try again</button>}
        </div>
      </div>}
      {!state && <p className="source-note">Source <a href="https://data.gov.in/resource/registrars-companies-roc-wise-company-master-data">MCA / OGD India</a>. Government dataset information may not reflect current status.</p>}
    </section>
  </>;
}
