import { useQuietMotion } from './motionPreferences';

const railPaths = [
  'M 30 0 V 110 Q 30 125 44 138 L 73 166 Q 86 179 86 198 V 310 Q 86 327 70 340 L 42 364 Q 28 376 28 396 V 520 Q 28 537 43 550 L 70 574 Q 84 587 84 606 V 735 Q 84 752 69 765 L 40 790 Q 27 802 27 820 V 1000',
  'M 52 0 V 98 Q 52 112 65 124 L 94 151 Q 104 161 104 180 V 301 Q 104 324 86 341 L 58 365 Q 47 375 47 394 V 508 Q 47 524 62 538 L 91 564 Q 104 576 104 596 V 725 Q 104 749 86 765 L 59 789 Q 47 800 47 820 V 1000',
];
const bridgePaths = [
  'M 0 8 H 64 Q 76 8 86 18 L 94 26 Q 102 34 114 34 H 164',
  'M 360 8 H 296 Q 284 8 274 18 L 266 26 Q 258 34 246 34 H 196',
];

function CircuitDrawing({ paths, bridge = false }: { paths: string[]; bridge?: boolean }) {
  const quiet = useQuietMotion();
  return (
    <svg
      viewBox={bridge ? '0 0 360 36' : '0 0 120 1000'}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((path, index) => (
        <g key={path}>
          <path className="circuit-line" d={path} />
          {!quiet && <circle className="circuit-pulse" r={bridge ? 2 : 2.6}>
            <animateMotion
              dur={`${(bridge ? 6 : 11) + index * 3}s`}
              begin={`${index * -4}s`}
              repeatCount="indefinite"
              path={path}
            />
          </circle>}
          {quiet && bridge && (
            <circle
              className={'mobile-circuit-pulse ' + (index ? 'pulse-right' : 'pulse-left')}
              cx={index ? 360 : 0}
              cy="8"
              r="2"
            />
          )}
        </g>
      ))}
    </svg>
  );
}

export function CircuitRails() {
  return (
    <div className="circuit-rails" aria-hidden="true">
      <div className="circuit-rail"><CircuitDrawing paths={railPaths} /></div>
      <div className="circuit-rail circuit-rail-right"><CircuitDrawing paths={railPaths} /></div>
    </div>
  );
}

export function CircuitBridge() {
  return <div className="circuit-bridge"><CircuitDrawing paths={bridgePaths} bridge /></div>;
}
