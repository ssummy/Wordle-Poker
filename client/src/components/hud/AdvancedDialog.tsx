import { useRef, useState } from 'react';
import {
  normalizeLetters,
  validateAdvanced,
  type AdvancedEntry,
  type BoardGuess,
  type Color,
} from '@wordle/shared';

const TILE_BG: Record<Color, string> = { grey: '#787c7e', yellow: '#c9b458', green: '#6aaa64' };
const NEXT: Record<Color, Color> = { grey: 'yellow', yellow: 'green', green: 'grey' };
/** A row in the colors list. A null color means nothing is known about that letter. */
type Row = { word: string; pattern: readonly (Color | null)[] };
const EMPTY5 = ['', '', '', '', ''];

export interface AdvancedDialogProps {
  initial: readonly AdvancedEntry[];
  /** Every guess this node already applies (board guesses and hand-colored ones), shown read-only first. */
  guessed?: readonly Row[];
  /** Guesses whose colors the player picked by hand; shown read-only. */
  colored?: readonly BoardGuess[];
  /** The node's current Eliminated_Letters; the dialog edits a draft copy. */
  eliminated?: ReadonlySet<string>;
  /** Returns an error message or null on success. The parent closes the dialog on success. */
  onConfirm: (entries: AdvancedEntry[], eliminated: string[], addedColored: BoardGuess[]) => string | null;
  onCancel: () => void;
}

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
});

/**
 * Advanced editor (Req 7.2-7.6). Type up to five letters into the squares, press Confirm (or Enter
 * in the last square), click the squares to pick grey, yellow or green, then Confirm again.
 * Green becomes a known position, yellow becomes present-not-at, grey eliminates the letter.
 * Eliminated letters can be added and removed. Edits live in draft state, so cancel discards them.
 */
export function AdvancedDialog({ initial, guessed = [], colored = [], eliminated, onConfirm, onCancel }: AdvancedDialogProps) {
  const [entries, setEntries] = useState<AdvancedEntry[]>(() => initial.map((e) => ({ ...e })));
  const [elim, setElim] = useState<string[]>(() => [...(eliminated ?? [])].sort());
  const [elimText, setElimText] = useState('');
  const [squares, setSquares] = useState<string[]>(EMPTY5);
  const [colors, setColors] = useState<Color[]>(['grey', 'grey', 'grey', 'grey', 'grey']);
  const [stage, setStage] = useState<'typing' | 'coloring'>('typing');
  const [error, setError] = useState<string | null>(null);
  /** Rows confirmed in this dialog session (blank squares are spaces). Saved on the final Confirm. */
  const [added, setAdded] = useState<BoardGuess[]>([]);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const anyLetters = squares.some((s) => s !== '');
  // Guessed rows first, then hand-colored rows not already among them, then rows added in this dialog.
  const key = (g: Row) => g.word + '|' + g.pattern.join(',');
  const seen = new Set(guessed.map(key));
  const allColored: Row[] = [...guessed, ...colored.filter((g) => !seen.has(key(g))), ...added];

  const addElim = () => {
    const letters = normalizeLetters(elimText);
    setElim([...new Set([...elim, ...letters])].sort());
    setElimText('');
    setError(null);
  };

  const setSquare = (i: number, value: string) => {
    const letter = value.toLowerCase().replace(/[^a-z]/g, '').slice(-1);
    setSquares(squares.map((s, j) => (j === i ? letter : s)));
    setError(null);
    if (letter && i < 4) refs.current[i + 1]?.focus();
  };

  /**
   * Typing stage: Confirm with letters moves on to coloring. Coloring stage: Confirm adds the row
   * to the colors list and returns to typing. Confirm with empty squares saves everything and closes.
   */
  const confirm = () => {
    if (stage === 'typing' && anyLetters) {
      setStage('coloring');
      setError(null);
      return;
    }
    if (stage === 'coloring') {
      addRow();
      return;
    }
    const err = onConfirm(entries, elim, added);
    if (err) setError(err);
  };

  const addRow = () => {
    let nextEntries = [...entries];
    let nextElim = [...elim];
    const used = new Set<string>();
    squares.forEach((l, i) => {
      if (l && colors[i] !== 'grey') used.add(l);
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
      } else if (!used.has(l) && !nextEntries.some((e) => e.letter === l)) {
        nextElim.push(l);
      }
    });
    nextElim = [...new Set(nextElim)].sort();
    const v = validateAdvanced(nextEntries);
    if (!v.ok) {
      setError(v.error.message);
      return;
    }
    setEntries(nextEntries);
    setElim(nextElim);
    setAdded([
      ...added,
      { word: squares.map((s) => s || ' ').join(''), pattern: colors.slice() as BoardGuess['pattern'] },
    ]);
    setSquares(EMPTY5);
    setColors(['grey', 'grey', 'grey', 'grey', 'grey']);
    setStage('typing');
    setError(null);
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Advanced known positions"
      className="advanced-dialog"
      style={{
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        background: 'var(--dialog-bg, #fff)',
        color: 'var(--fg, #111)',
        border: '1px solid var(--border, #888)',
        borderRadius: 6,
        padding: 16,
        zIndex: 100,
        width: 460,
        maxWidth: '95vw',
        boxSizing: 'border-box',
        maxHeight: '90vh',
        overflow: 'auto',
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <h3 style={{ marginTop: 0 }}>Advanced</h3>

      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', marginBottom: 12 }}>
        <div className="colored-guesses" aria-label="Colors you set" style={{ flex: 1, minWidth: 0 }}>
          {allColored.length > 0 && (
            <>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Colors you set</div>
              {allColored.map((g, i) => (
                <div key={i} style={{ display: 'flex', gap: 2, marginBottom: 2 }}>
                  {[...g.word].map((ch, j) =>
                    ch === ' ' ? (
                      <span key={j} style={{ ...tileStyle('transparent'), border: '2px solid var(--border, #888)', boxSizing: 'border-box' }} />
                    ) : (
                      <span key={j} title={g.pattern[j] ?? 'unknown'}
                        style={
                          g.pattern[j]
                            ? tileStyle(TILE_BG[g.pattern[j] as Color])
                            : { ...tileStyle('transparent'), color: 'inherit', border: '2px solid var(--border, #888)', boxSizing: 'border-box' }
                        }
                      >
                        {ch}
                      </span>
                    ),
                  )}
                </div>
              ))}
            </>
          )}
          <div style={{ fontWeight: 600, margin: '8px 0 4px' }}>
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
                  inputMode="text"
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
                <span key={i} style={{ ...tileStyle('transparent'), border: '2px solid var(--border, #888)', boxSizing: 'border-box' }} />
              ),
            )}
            {stage === 'typing' && (
              <button type="button" onClick={confirm} style={{ marginLeft: 6 }}>
                Confirm
              </button>
            )}
          </div>
        </div>

        <div className="eliminated-summary" aria-label="Eliminated letters" style={{ width: 120, flexShrink: 0 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>Eliminated letters</div>
          <div
            role="list"
            style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 172, overflowY: 'auto', alignItems: 'flex-start' }}
          >
            {elim.length === 0 && <span style={{ opacity: 0.6 }}>none</span>}
            {elim.map((l) => (
              <button
                key={l}
                type="button"
                role="listitem"
                title="Click to restore this letter"
                aria-label={`Restore ${l.toUpperCase()}`}
                onClick={() => setElim(elim.filter((x) => x !== l))}
                style={{ ...tileStyle(TILE_BG.grey), cursor: 'pointer', flexShrink: 0 }}
              >
                {l}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
            <input
              type="text"
              aria-label="Letters to eliminate"
              value={elimText}
              onChange={(e) => setElimText(normalizeLetters(e.target.value).join(''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addElim();
                }
              }}
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
            <button type="button" onClick={addElim}>
              Eliminate
            </button>
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" className="hud-error">
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
        {stage === 'coloring' && (
          <button type="button" onClick={() => setStage('typing')}>
            Back
          </button>
        )}
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={confirm}>
          Confirm
        </button>
      </div>
    </div>
  );
}