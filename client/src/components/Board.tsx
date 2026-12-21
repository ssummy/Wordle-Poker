import type { BoardState, Color, Pattern } from '@wordle/shared';

export const ROWS = 6;
export const COLS = 5;

export interface BoardGuess {
  word: string;
  pattern: Pattern;
}

export interface BoardProps {
  /** Submitted guesses with their Tile_Colors. */
  guesses: readonly BoardGuess[];
  /** Letters typed into the current row, not yet submitted. */
  current: string;
  state: BoardState;
  /** Shown on loss. Req 2.6. */
  secret?: string;
  /** Transient error such as "too short" or "not in word list". Req 2.3, 2.4. */
  message?: string | null;
}

const COLOR_CLASS: Record<Color, string> = {
  green: 'tile-green',
  yellow: 'tile-yellow',
  grey: 'tile-grey',
};

const tileStyle = (color: Color | null): React.CSSProperties => ({
  width: 52,
  height: 52,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 28,
  fontWeight: 700,
  textTransform: 'uppercase',
  boxSizing: 'border-box',
  color: color ? '#fff' : 'inherit',
  border: color ? 'none' : '2px solid #888',
  background:
    color === 'green' ? '#538d4e' : color === 'yellow' ? '#b59f3b' : color === 'grey' ? '#3a3a3c' : 'transparent',
});

/** 6 by 5 Wordle grid with message and result display. Req 2.1, 2.3, 2.4, 2.5, 2.6. */
export function Board({ guesses, current, state, secret, message }: BoardProps) {
  const rows: { letters: string; pattern: Pattern | null }[] = [];
  for (let r = 0; r < ROWS; r++) {
    if (r < guesses.length) rows.push({ letters: guesses[r].word, pattern: guesses[r].pattern });
    else if (r === guesses.length && state === 'playing') rows.push({ letters: current, pattern: null });
    else rows.push({ letters: '', pattern: null });
  }

  return (
    <div className="board-wrap" style={{ display: 'inline-block', textAlign: 'center' }}>
      <div className="board" role="grid" aria-label="Wordle board" style={{ display: 'grid', gap: 5 }}>
        {rows.map((row, r) => (
          <div key={r} role="row" className="board-row" style={{ display: 'flex', gap: 5 }}>
            {Array.from({ length: COLS }, (_, c) => {
              const color = row.pattern ? row.pattern[c] : null;
              return (
                <div
                  key={c}
                  role="gridcell"
                  className={`tile ${color ? COLOR_CLASS[color] : ''}`}
                  data-color={color ?? undefined}
                  style={tileStyle(color)}
                >
                  {row.letters[c] ?? ''}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="board-status" role="status" aria-live="polite" style={{ minHeight: 28, marginTop: 8 }}>
        {state === 'won' ? (
          <span className="board-win">
            You won in {guesses.length} {guesses.length === 1 ? 'guess' : 'guesses'}!
          </span>
        ) : state === 'lost' ? (
          <span className="board-loss">
            Out of guesses. The word was <strong>{(secret ?? '').toUpperCase()}</strong>.
          </span>
        ) : message ? (
          <span className="board-error">{message}</span>
        ) : null}
      </div>
    </div>
  );
}
