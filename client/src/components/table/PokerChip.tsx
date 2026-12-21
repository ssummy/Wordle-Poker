export interface PokerChipProps {
  /** Rounds won; printed in the center of the chip. */
  count: number;
  /** Diameter in pixels. */
  size?: number;
}

/** Red poker chip with white edge stripes, a dashed inner ring and the win count in the middle. */
export function PokerChip({ count, size = 40 }: PokerChipProps) {
  const label = count === 1 ? '1 round won' : count + ' rounds won';
  return (
    <svg
      className="poker-chip"
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ flexShrink: 0, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.6))' }}
    >
      <title>{label}</title>
      <circle cx="50" cy="50" r="49" fill="#c0392b" stroke="#7f1d14" strokeWidth="2" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x="43" y="2" width="14" height="13" rx="2" fill="#fff" transform={'rotate(' + i * 45 + ' 50 50)'} />
      ))}
      <circle cx="50" cy="50" r="34" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="9 7" strokeLinecap="round" />
      <circle cx="50" cy="50" r="27" fill="#b3321f" stroke="#e7a49b" strokeWidth="1.5" />
      <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#fff"
        fontWeight="700"
        fontSize={count >= 10 ? 26 : 34}
        fontFamily="system-ui, sans-serif"
      >
        {count}
      </text>
    </svg>
  );
}