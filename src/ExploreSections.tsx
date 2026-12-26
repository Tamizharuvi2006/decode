import { useState } from 'react';
import { CircuitBridge, CircuitRails } from './SectionCircuit';
import './explore.css';

const examples = {
  CIN: {
    value: 'U62013MH2023PTC411571',
    segments: [
      ['U', 'Listing', 'U indicates an unlisted company. L indicates a listed company.'],
      ['62013', 'Industry', 'The five-digit activity code describes the industry classification.'],
      ['MH', 'State', 'MH identifies Maharashtra in the encoded jurisdiction.'],
      ['2023', 'Year', 'The four digits indicate the year of incorporation.'],
      ['PTC', 'Company type', 'PTC identifies a private limited company.'],
      ['411571', 'Registration', 'The six-digit registration number is assigned by the registrar.'],
    ],
  },
  LLPIN: {
    value: 'AAA-1234',
    segments: [
      ['AAA', 'Prefix', 'The three-character prefix forms the first part of the LLPIN.'],
      ['-', 'Separator', 'A hyphen separates the prefix from the serial number.'],
      ['1234', 'Serial', 'The four-digit serial number includes any leading zeros.'],
    ],
  },
} as const;

const steps = [
  ['Enter an identifier', 'Paste a CIN or LLPIN, or check a batch of up to 5,000 identifiers.'],
  ['Decode the format', 'Review the structure, reference codes and any formatting adjustments.'],
  ['Explore the details', 'Select a segment to understand it and optionally look up a matching record.'],
];

export function ExploreSections({ onTry }: { onTry: (value: string) => void }) {
  const [kind, setKind] = useState<'CIN' | 'LLPIN'>('CIN');
  const [active, setActive] = useState(2);
  const example = examples[kind];
  const selected = example.segments[active];

  function changeKind(next: 'CIN' | 'LLPIN') {
    setKind(next);
    setActive(0);
  }

  return (
    <div className="explore">
      <CircuitRails />
      <section id="guide" className="explore-section anatomy-section">
        <div className="explore-inner">
          <div className="explore-heading">
            <span className="eyebrow"><i /> Identifier anatomy</span>
            <h2>Understand each segment.</h2>
            <p>Explore the structure of an Indian company or LLP identifier, one part at a time.</p>
          </div>
          <div className="anatomy-board">
            <div className="board-header">
              <div>
                <span className="board-label">Interactive example</span>
                <strong>{example.value}</strong>
              </div>
              <div className="kind-switch" role="group" aria-label="Identifier type">
                {(['CIN', 'LLPIN'] as const).map((type) => (
                  <button key={type} type="button" aria-pressed={kind === type} onClick={() => changeKind(type)}>{type}</button>
                ))}
              </div>
            </div>
            <div className={'anatomy-parts ' + (kind === 'LLPIN' ? 'llp-parts' : '')}>
              {example.segments.map(([code, label], index) => (
                <button type="button" key={label} aria-pressed={active === index} onClick={() => setActive(index)}>
                  <strong>{code}</strong>
                  <span className="segment-label">{label}</span>
                  {active === index && <span className="mobile-segment-help">{example.segments[index][2]}</span>}
                </button>
              ))}
            </div>
            <div className="segment-detail" aria-live="polite">
              <span className="segment-index">{String(active + 1).padStart(2, '0')}</span>
              <div><strong>{selected[1]}</strong><p>{selected[2]}</p></div>
            </div>
            <div className="board-footer">
              <span>Select any segment to see its meaning.</span>
              <button type="button" onClick={() => onTry(example.value)}>Try this {kind} <span aria-hidden="true">→</span></button>
            </div>
          </div>
        </div>
      </section>

      <section className="explore-section profile-section" aria-labelledby="profile-title">
        <CircuitBridge />
        <div className="explore-inner profile-layout">
          <div className="explore-heading">
            <span className="eyebrow"><i /> Company Intelligence</span>
            <h2 id="profile-title">Explore a matching profile.</h2>
            <p>When lookup is available, a matching government dataset record can add context to a decoded identifier.</p>
            <span className="profile-note">Dataset records may be historical. Confirm current registration with MCA.</span>
          </div>
          <div className="profile-sample">
            <div className="sample-top"><span className="board-label">Illustrative profile</span><span className="sample-status">Example</span></div>
            <div className="sample-name"><span className="sample-icon" aria-hidden="true">D</span><div><strong>Example Industries Private Limited</strong><code>U62013MH2023PTC411571</code></div></div>
            <dl className="sample-fields">
              <div><dt>State</dt><dd>Maharashtra</dd></div>
              <div><dt>Incorporation year</dt><dd>2023</dd></div>
              <div><dt>Listing</dt><dd>Unlisted</dd></div>
              <div><dt>Company type</dt><dd>Private limited</dd></div>
            </dl>
            <small>Sample presentation based on the identifier format.</small>
          </div>
        </div>
      </section>

      <section className="explore-section workflow-section" aria-labelledby="workflow-title">
        <CircuitBridge />
        <div className="explore-inner">
          <div className="explore-heading">
            <span className="eyebrow"><i /> Workflow</span>
            <h2 id="workflow-title">From input to insight.</h2>
          </div>
          <div className="workflow-cards">
            {steps.map(([title, description], index) => (
              <div className="workflow-card" key={title}>
                <span className="step-number">0{index + 1}</span>
                <h3>{title}</h3><p>{description}</p>
              </div>
            ))}
          </div>
          <div className="privacy-strip">
            <div><strong>Local format checks</strong><p>Format checks run in your browser. When enabled, lookups send the identifier to the lookup service.</p></div>
            <a href="#sources" onClick={() => {
              const sources = document.getElementById('sources');
              if (sources instanceof HTMLDetailsElement) sources.open = true;
            }}>Sources &amp; limitations <span aria-hidden="true">↗</span></a>
          </div>
        </div>
      </section>
    </div>
  );
}
