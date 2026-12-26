import { useEffect, useRef, useState } from 'react';
import { decodeInput, parseInput } from './core/smartInput';
import { validateIdentifier } from './core';
import { Anatomy, Results } from './Results';
import { CursorGrid } from './CursorGrid';
import { autoCompanyLookup, companyLookupAvailable } from './features/company-intelligence/lookupPolicy';
import './styles.css';

const company = 'U62013MH2023PTC411571';
const llp = 'AAA-1234';
const examples = {
  'Company CIN': company,
  LLPIN: llp,
  'Bulk identifiers': ['L17110MH1973PLC019786', company, llp, 'AAA-12O4'].join('\n'),
};

function Guide() {
  const [sample, setSample] = useState(company);
  const result = validateIdentifier(sample);
  return (
    <section id="guide">
      <h2>How it works</h2>
      <p>
        <b>CIN</b> · A Corporate Identity Number describes a company in six parts.
      </p>
      <p>
        <b>LLPIN</b> · A Limited Liability Partnership Identification Number uses a prefix and
        serial number.
      </p>
      <div className="examples">
        Explore an example
        {[company, llp].map((id) => (
          <button key={id} aria-pressed={sample === id} onClick={() => setSample(id)}>
            {id === company ? 'CIN' : 'LLPIN'}
          </button>
        ))}
      </div>
      <Anatomy key={sample} result={result} />
    </section>
  );
}

function Footer() {
  return (
    <footer>
      <strong>Decode CIN</strong>
      <p>Independent format checker. Confirm registration separately with MCA.</p>
      <details id="sources">
        <summary>Sources and limitations</summary>
        <p>
            Format checks run locally in your browser. {companyLookupAvailable ? (autoCompanyLookup ? 'Single submissions send the identifier for company lookup.' : 'Company lookup is optional.') : 'Company lookup is unavailable in this deployment.'} {companyLookupAvailable && 'Bulk lookups send only the selected identifier.'} Local rules check format and
          reference codes only. Historical coverage is incomplete. Confirm registration, names and
          current status through MCA records.
        </p>
        <p>
          LLPINs leave state and incorporation year unknown. Listing is inapplicable. Domestic or
          foreign jurisdiction requires separate records.
        </p>
        <a href="https://des.delhi.gov.in/sites/default/files/DES/generic_multiple_files/asi_instruction_manual_1.pdf#page=24">
          ASI manual · CIN structure
        </a>
        <a href="https://mca.gov.in/content/mca/global/en/help-faq/faqs/company-services/incorporation.html">
          MCA · incorporation guidance
        </a>
        <a href="https://mca.gov.in/content/dam/mca/pdf/Revised-Filing-Steps-and-FAQs-of-Form-3-LLP-20230607.pdf#page=4">
          MCA · LLP examples
        </a>
      </details>
    </footer>
  );
}

export default function App() {
  const [input, setInput] = useState('');
  const [batch, setBatch] = useState<ReturnType<typeof decodeInput>>();
  const [error, setError] = useState('');
  const [count, setCount] = useState('0 identifiers');
  const field = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const parsed = parseInput(input);
      const n = parsed.entries.length;
      setCount(parsed.error || n + ' identifier' + (n === 1 ? '' : 's'));
    }, 150);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    if (batch) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }, [batch]);
  useEffect(() => {
    const area = field.current;
    if (!area || CSS.supports('field-sizing', 'content')) return;
    function fit() {
      if (!area) return;
      area.style.height = 'auto';
      area.style.height = Math.min(area.scrollHeight, 216) + 'px';
    }
    const frame = requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
    };
  }, [input]);

  function edit(value: string) {
    setInput(value);
    setError('');
    setBatch(undefined);
  }
  return (
    <>
      <header id="top">
        <CursorGrid />
        <strong>
          <img src="/decode.svg" width="32" height="32" alt="" /> Decode CIN
        </strong>
        <a href="#guide">
          How it works <span aria-hidden="true">↘</span>
        </a>
      </header>
      <main>
        <div className="hero">
          <CursorGrid ambient />
          <h1>
            More than just a number.
            <br />
            <em>Know what it means.</em>
          </h1>
          <p>Check, decode and understand Indian CINs and LLPINs.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const next = decodeInput(input);
              if (!next.results.length) {
                setError(next.error || 'Enter at least one CIN or LLPIN.');
                field.current?.focus();
                return;
              }
              setBatch(next);
            }}
          >
            <div className="editor">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="M15 15L22 22" />
              </svg>
              <textarea
                ref={field}
                aria-label="CINs and LLPINs"
                aria-describedby="hint error"
                aria-invalid={!!error}
                value={input}
                onChange={(e) => edit(e.target.value)}
                placeholder="Enter or paste CINs and LLPINs…"
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                rows={2}
              />
            </div>
            <div className="actions">
              <span>{count}</span>
              {input && (
                <button
                  type="button"
                  onClick={() => {
                    edit('');
                    field.current?.focus();
                  }}
                >
                  Clear
                </button>
              )}

              <button className="primary">
                Decode <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
          <div role="alert" id="error">
            {error}
          </div>
          <small id="hint">Separate with spaces, commas or new lines. Up to 5,000 per check.</small>
          <div className="examples">
            <span>Try</span>
            {Object.entries(examples).map(([name, value]) => (
              <button
                key={name}
                onClick={() => {
                  edit(value);
                  field.current?.focus();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <small>
              Format checks run locally. {companyLookupAvailable ? (autoCompanyLookup ? 'Decoding a single identifier sends it to our company lookup service.' : 'Company lookup is optional. Bulk lookups are always optional.') : 'Company lookup is unavailable in this deployment.'}
            <br />
            Government dataset matches may be historical. No live MCA verification.
          </small>
        </div>
        <div role="status" className="sr">
          {batch &&
            batch.results.length +
              ' checked, ' +
              batch.counts.valid +
              ' valid format, ' +
              batch.counts.invalid +
              ' invalid, ' +
              batch.counts.uncertain +
              ' flagged for review'}
        </div>
        {batch && (
          <section id="results">
            <h2 ref={heading} tabIndex={-1}>
              Results
            </h2>
            <p>Format checks run locally. Dataset matches may be historical and do not verify current registration.</p>
            {batch.results.length > 1 && (
              <div className="summary">
                <span>{batch.results.length} checked</span>
                <span className="valid">{batch.counts.valid} valid format</span>
                <span className="invalid">{batch.counts.invalid} invalid</span>
                <span className="uncertain">{batch.counts.uncertain} flagged for review</span>
              </div>
            )}
            <Results key={batch.raw} rows={batch.results} />
            <a href="#top">Back to input ↑</a>
          </section>
        )}
        <Guide />
        <Footer />
      </main>
    </>
  );
}
