import { useState } from 'react';
import type { Pie } from '@wordle/shared';

const COLORS = { grey: '#787c7e', yellow: '#c9b458', green: '#6aaa64' } as const;
const DEFAULT_SIZE = 44;

type Seg = 'grey' | 'yellow' | 'green';
const ORDER: Seg[] = ['green', 'yellow', 'grey'];

function arcPath(start: number, end: number, R: number): string {
  // angles in turns (0..1), starting at 12 o'clock, clockwise
  const a0 = start * 2 * Math.PI - Math.PI / 2;
  const a1 = end * 2 * Math.PI - Math.PI / 2;
  const x0 = R + R * Math.cos(a0);
  const y0 = R + R * Math.sin(a0);
  const x1 = R + R * Math.cos(a1);
  const y1 = R + R * Math.sin(a1);
  const large = end - start > 0.5 ? 1 : 0;
  return `M ${R} ${R} L ${x0} ${y0} A ${R} ${R} 0 ${large} 1 ${x1} ${y1} Z`;
}

export interface LetterPieProps {
  letter: string;
  pie: Pie;
  /** What the counts measure in the tooltip. Defaults to words (HUD). */
  unit?: string;
  /** When set and there are no counts, the pie is filled with this color instead of left empty. */
  emptyFill?: string;
  /** Diameter in pixels. Defaults to 44. */
  size?: number;
}

/** SVG pie behind a letter. Hover or focus shows counts and percentages (Req 4.1, 4.8). */
export function LetterPie({ letter, pie, unit = 'words', emptyFill, size = DEFAULT_SIZE }: LetterPieProps) {
  const SIZE = size;
  const R = SIZE / 2;
  const [open, setOpen] = useState(false);
  const total = pie.counts.grey + pie.counts.yellow + pie.counts.green;
  const label = ORDER.map((s) => `${s}: ${pie.counts[s]} ${unit}, ${pie[s]}%`).join('; ');

  let acc = 0;
  const segments = ORDER.map((s) => {
    const frac = total > 0 ? pie.counts[s] / total : 0;
    const start = acc;
    acc += frac;
    return { s, frac, start, end: acc };
  }).filter((x) => x.frac > 0);

  return (
    <span
      className="letter-pie"
      tabIndex={0}
      role="img"
      aria-label={`${letter.toUpperCase()}: ${label}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      style={{ position: 'relative', display: 'inline-block', width: SIZE, height: SIZE }}
    >
      <svg width={SIZE} height={SIZE} data-empty={total === 0 ? 'true' : undefined} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        {total === 0 && emptyFill && <circle cx={R} cy={R} r={R} fill={emptyFill} stroke="#bbb" />}
        {segments.map((x) =>
          x.frac >= 1 ? (
            <circle key={x.s} cx={R} cy={R} r={R} fill={COLORS[x.s]} data-segment={x.s} />
          ) : (
            <path key={x.s} d={arcPath(x.start, x.end, R)} fill={COLORS[x.s]} data-segment={x.s} />
          ),
        )}
      </svg>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: SIZE < 36 ? Math.round(SIZE * 0.5) : undefined,
          color: total === 0 && emptyFill ? '#1a1a1b' : '#fff',
          textShadow: total === 0 && emptyFill ? 'none' : '0 0 3px #000',
        }}
      >
        {letter.toUpperCase()}
      </span>
      {open && (
        <span
          className="letter-pie-panel"
          role="tooltip"
          style={{
            position: 'absolute',
            top: SIZE + 4,
            left: 0,
            zIndex: 10,
            background: '#222',
            color: '#fff',
            padding: '4px 8px',
            borderRadius: 4,
            fontSize: 12,
            whiteSpace: 'nowrap',
          }}
        >
          {ORDER.map((s) => (
            <span key={s} style={{ display: 'block' }} data-color={s}>
              <span style={{ color: COLORS[s] === COLORS.grey ? '#bbb' : COLORS[s] }}>■</span> {s}:{' '}
              {pie.counts[s]} ({pie[s]}%)
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
