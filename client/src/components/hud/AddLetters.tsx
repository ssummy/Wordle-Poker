import { useRef, useState } from 'react';
import { validateAdvanced, type AdvancedEntry, type BoardGuess, type Color } from '@wordle/shared';

const TILE_BG: Record<Color, string> = { grey: '#787c7e', yellow: '#c9b458', green: '#6aaa64' };
const NEXT: Record<Color, Color> = { grey: 'yellow', yellow: 'green', green: 'grey' };
const EMPTY5 = ['', '', '', '', ''];
const GREY5: Color[] = ['grey', 'grey', 'grey', 'grey', 'grey'];

const tileStyle = (bg: string): React.CSSProperties => ({
  background: bg,
  color: '#fff',
  width: 28,
  height: 28,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: 700,
  textTransform: 'uppercase',
  border: 'none',
  padding: 0,
  boxSizing: 'border-box',
});
const blankTile: React.CSSProperties = { ...tileStyle('transparent'), border: '2px solid var(--border, #888)' };

export interface AddLettersProps {
  /** The node's current known and present-not-at letters. */
  entries: readonly AdvancedEntry[];
  /** The node's current eliminated letters. */
  eliminated: ReadonlySet<string>;
  /** Other Players' visible tiles, shown read-only under the title Flipped Letters. */
  flipped?: readonly { word: string; pattern: readonly (Color | null)[] }[];
  /** Rows the player colored by hand earlier, shown above the squares. */
  colored?: readonly BoardGuess[];
  /** Saves the result. Returns an error message or null on success. */
  onApply: (entries: AdvancedEntry[], eliminated: string[], added: BoardGuess[]) => string | null;
}

/**
 * Type up to five letters into the squares and press Confirm (or Enter in the last square), click a
 * square to cycle grey, yellow and green, then press Confirm again to apply. Green becomes a known
 * position, yellow becomes present-not-at, and grey eliminates the letter.
 */
export function AddLetters({ entries, eliminated, flipped = [], colored = [], onApply }: AddLettersProps) {
  const [squares, setSquares] = useState<string[]>(EMPTY5);
  const [colors, setColors] = useState<Color[]>(GREY5);
  const [stage, setStage] = useState<'typing' | 'coloring'>('typing');
  const [error, setError] = useState<string | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const anyLetters = squares.some((s) => s !== '');

  const setSquare = (i: number, value: string) => {
    const letter = value.toLowerCase().replace(/[^a-z]/g, '').slice(-1);
    setSquares(squares.map((s, j) => (j === i ? letter : s)));
    setError(null);
    if (letter && i < 4) refs.current[i + 1]?.focus();
  };

  const apply = () => {
    let nextEntries = [...entries];
    const nextElim = new Set(eliminated);
    const inWord = new Set<string>();
    squares.forEach((l, i) => {
      if (l && colors[i] !== 'grey') inWord.add(l);
    });
    squares.forEach((l, i) => {
      if (!l) return;
      const c = colors[i];
      if (c === 'green') {
        nextEntries = nextEntries.filter((e) => !(e.mode === 'known' && e.position === i));
        nextEntries.push({ letter: l, position: i, mode: 'known' });
      } else if (c === 'yellow') {
        if (!nextEntries.some((e) => e.mode === 'presentNotAt' && e.letter === l && e.position === i)) {
          nextEntries.push({ letter: l, position: i, mode: 'presentNotAt' });
        }
      } else if (!inWord.has(l) && !nextEntries.some((e) => e.letter === l)) {
        nextElim.add(l);
      }
    });
    // A letter the player just marked yellow or green is in the word, so it cannot stay eliminated.
    for (const l of inWord) nextElim.delete(l);
    const v = validateAdvanced(nextEntries);
    if (!v.ok) {
      setError(v.error.message);
      return;
    }
    const row: BoardGuess = {
      word: squares.map((s) => s || ' ').join(''),
      pattern: colors.slice() as BoardGuess['pattern'],
    };
    const err = onApply(nextEntries, [...nextElim].sort(), [row]);
    if (err) {
      setError(err);
      return;
    }
    setSquares(EMPTY5);
    setColors(GREY5);
    setStage('typing');
    setError(null);
  };

  const confirm = () => {
    if (stage === 'typing') {
      if (anyLetters) {
        setStage('coloring');
        setError(null);
      }
      return;
    }
    apply();
  };

  return (
    <div className="add-letters" style={{ margin: '6px 0' }}>
      {flipped.length > 0 && (
        <div className="flipped-letters" aria-label="Flipped Letters" style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Flipped Letters</div>
          {flipped.map((g, i) => (
            <div key={i} style={{ display: 'flex', gap: 2, marginBottom: 2 }}>
              {[...g.word].map((ch, j) =>
                ch === ' ' || !g.pattern[j] ? (
                  <span key={j} style={blankTile} />
                ) : (
                  <span key={j} title={g.pattern[j] as string} style={tileStyle(TILE_BG[g.pattern[j] as Color])}>
                    {ch}
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
      )}
      {colored.length > 0 && (
        <div aria-label="Colors you set" style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Colors you set</div>
          {colored.map((g, i) => (
            <div key={i} style={{ display: 'flex', gap: 2, marginBottom: 2 }}>
              {[...g.word].map((ch, j) =>
                ch === ' ' ? (
                  <span key={j} style={blankTile} />
                ) : (
                  <span key={j} title={g.pattern[j]} style={tileStyle(TILE_BG[g.pattern[j]])}>
                    {ch}
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
      )}
      <div style={{ fontWeight: 600, marginBottom: 4 }}>
        {stage === 'typing' ? 'Add letters' : 'Click to change color'}
      </div>
      <div style={{ display: 'flex', gap: 2, alignItems: 'center' }} aria-label="Letter squares">
        {squares.map((s, i) =>
          stage === 'typing' ? (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="text"
              maxLength={1}
              aria-label={`Square ${i + 1}`}
              value={s}
              onChange={(e) => setSquare(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !s && i > 0) refs.current[i - 1]?.focus();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (i === 4) confirm();
                  else refs.current[i + 1]?.focus();
                }
              }}
              style={{
                width: 28,
                height: 28,
                boxSizing: 'border-box',
                textAlign: 'center',
                textTransform: 'uppercase',
                fontWeight: 700,
                padding: 0,
                border: '2px solid var(--border, #888)',
              }}
            />
          ) : s ? (
            <button
              key={i}
              type="button"
              aria-label={`Square ${i + 1} ${colors[i]}`}
              onClick={() => setColors(colors.map((c, j) => (j === i ? NEXT[c] : c)))}
              style={{ ...tileStyle(TILE_BG[colors[i]]), cursor: 'pointer' }}
            >
              {s}
            </button>
          ) : (
            <span key={i} style={blankTile} />
          ),
        )}
        <button type="button" onClick={confirm} disabled={stage === 'typing' && !anyLetters} style={{ marginLeft: 6 }}>
          Confirm
        </button>
        {stage === 'coloring' && (
          <button type="button" onClick={() => setStage('typing')}>
            Back
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="hud-error">
          {error}
        </div>
      )}
    </div>
  );
}