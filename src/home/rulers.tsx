/** The printed parts of the mat: numbers along two edges, the lines for 45 and 60 degrees, and a few old cuts. */
export function Rulers() {
  const numbers = Array.from({ length: 40 }, (_, i) => i + 1);
  return (
    <div className="rule" aria-hidden="true" translate="no">
      <div className="rule-top">
        {numbers.map((n) => (
          <span key={n} style={{ "--n": n } as React.CSSProperties}>
            {n}
          </span>
        ))}
      </div>
      <div className="rule-side">
        {numbers.slice(0, 22).map((n) => (
          <span key={n} style={{ "--n": n } as React.CSSProperties}>
            {n}
          </span>
        ))}
      </div>
      <svg className="rule-angles">
        <g className="rule-lines">
          <line x1="0" y1="0" x2="4000" y2="4000" />
          <line x1="0" y1="0" x2="2309" y2="4000" />
        </g>
        <g className="rule-cuts">
          <path d="M610 96l214 148M1012 40l-38 212M260 566l330-64M322 610l198 116M1330 640l-96 180M1204 128l244 32" />
        </g>
      </svg>
    </div>
  );
}
