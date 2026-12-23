import { useEffect, useRef, useState } from 'react';
import type { BoardGuess, Color, FlippedRow, LetterCell, LetterRow } from '@wordle/shared';

const TILE_BG: Record<Color, string> = { grey: '#787c7e', yellow: '#c9b458', green: '#6aaa64' };
const NEXT: Record<Color, Color> = { grey: 'yellow', yellow: 'green', green: 'grey' };
const EMPTY5 = ['', '', '', '', ''];
const GREY5: Color[] = ['grey', 'grey', 'grey', 'grey', 'grey'];
const BLANK: LetterCell = { letter: '', color: 'grey' };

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
const oneLetter = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '').slice(-1);

type Section = 'letters' | 'flipped';

/** Asks the component to start editing one square, e.g. after its letter was restored. */
export interface EditRequest {
  section: Section;
  row: number;
  col: number;
  letter: string;
  /** Changes every time, so asking twice for the same square still triggers. */
  nonce: number;
}

export interface AddLettersProps {
  /** Rows added with this feature. Their squares can be clicked to edit. */
  rows: readonly LetterRow[];
  /** Other Players' visible tiles, shown under the title Flipped Letters. Their squares can be edited too. */
  flipped?: readonly FlippedRow[];
  /** Guesses colored elsewhere (a Branch's own guess), shown read-only with the rows. */
  colored?: readonly BoardGuess[];
  /** Saves a new set of rows. Returns an error message or null on success. */
  onSetRows: (rows: LetterRow[]) => string | null;
  /** Saves edited Flipped Letters rows. Returns an error message or null on success. */
  onSetFlipped: (rows: FlippedRow[]) => string | null;
  editRequest?: EditRequest | null;
}

type Edit = { section: Section; row: number; col: number; text: string; color: Color; stage: 'typing' | 'coloring' };

/**
 * Add letters: type up to five letters, press Confirm (or Enter in the last square), click squares to
 * cycle grey, yellow and green, then press Confirm again. Click a square in "Colors you set" or in
 * "Flipped Letters" to change its letter, then confirm its color again.
 */
export function AddLetters({ rows, flipped = [], colored = [], onSetRows, onSetFlipped, editRequest }: AddLettersProps) {
  const [squares, setSquares] = useState<string[]>(EMPTY5);
  const [colors, setColors] = useState<Color[]>(GREY5);
  const [stage, setStage] = useState<'typing' | 'coloring'>('typing');
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const anyLetters = squares.some((s) => s !== '');

  // A restored letter's square becomes a text box ready for a new letter.
  useEffect(() => {
    if (editRequest) {
      setEdit({
        section: editRequest.section,
        row: editRequest.row,
        col: editRequest.col,
        text: editRequest.letter,
        color: 'grey',
        stage: 'typing',
      });
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editRequest?.nonce]);

  const setSquare = (i: number, value: string) => {
    const letter = oneLetter(value);
    setSquares(squares.map((s, j) => (j === i ? letter : s)));
    setError(null);
    if (letter && i < 4) refs.current[i + 1]?.focus();
  };

  const confirmNew = () => {
    if (stage === 'typing') {
      if (anyLetters) {
        setStage('coloring');
        setError(null);
      }
      return;
    }
    const row: LetterRow = squares.map((letter, i) => ({ letter, color: colors[i] }));
    const err = onSetRows([...rows, row]);
    if (err) {
      setError(err);
      return;
    }
    setSquares(EMPTY5);
    setColors(GREY5);
    setStage('typing');
    setError(null);
  };

  const finishEdit = (cell: LetterCell) => {
    if (!edit) return;
    let err: string | null;
    if (edit.section === 'letters') {
      err = onSetRows(rows.map((r, ri) => (ri === edit.row ? r.map((c, ci) => (ci === edit.col ? cell : c)) : r)));
    } else {
      err = onSetFlipped(
        flipped.map((r, ri) =>
          ri === edit.row
            ? { key: r.key, cells: r.cells.map((c, ci) => (ci === edit.col ? { letter: cell.letter, color: cell.color, edited: true } : c)) }
            : r,
        ),
      );
    }
    if (err) {
      setError(err);
      return;
    }
    setEdit(null);
    setError(null);
  };

  const confirmEdit = () => {
    if (!edit) return;
    if (edit.stage === 'typing') {
      if (edit.text === '') finishEdit(BLANK);
      else setEdit({ ...edit, stage: 'coloring' });
    } else {
      finishEdit({ letter: edit.text, color: edit.color });
    }
  };

  const cancelEdit = () => {
    if (edit?.section === 'letters') onSetRows(rows.map((r) => r)); // tidies away any row left completely blank
    setEdit(null);
    setError(null);
  };

  const readOnlyRow = (g: BoardGuess, key: string) => (
    <div key={key} style={{ display: 'flex', gap: 2, marginBottom: 2 }}>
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
  );

  const editableCell = (section: Section, cell: LetterCell, ri: number, ci: number) => {
    if (edit && edit.section === section && edit.row === ri && edit.col === ci) {
      return edit.stage === 'typing' ? (
        <input
          key={ci}
          autoFocus
          type="text"
          aria-label="Edit letter"
          value={edit.text}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setEdit({ ...edit, text: oneLetter(e.target.value) })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              confirmEdit();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              cancelEdit();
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
            border: '2px solid #ffd54a',
          }}
        />
      ) : (
        <button
          key={ci}
          type="button"
          aria-label={`Edited letter ${edit.text} ${edit.color}`}
          onClick={() => setEdit({ ...edit, color: NEXT[edit.color] })}
          style={{ ...tileStyle(TILE_BG[edit.color]), cursor: 'pointer', outline: '2px solid #ffd54a' }}
        >
          {edit.text}
        </button>
      );
    }
    return (
      <button
        key={ci}
        type="button"
        title="Click to change this letter"
        aria-label={cell.letter ? `Edit ${cell.letter.toUpperCase()}` : 'Edit blank square'}
        onClick={() => {
          setEdit({ section, row: ri, col: ci, text: cell.letter, color: cell.color, stage: 'typing' });
          setError(null);
        }}
        style={{ ...(cell.letter ? tileStyle(TILE_BG[cell.color]) : blankTile), cursor: 'pointer' }}
      >
        {cell.letter}
      </button>
    );
  };

  const editButtons = (section: Section, ri: number) =>
    edit && edit.section === section && edit.row === ri ? (
      <>
        <button type="button" onClick={confirmEdit} style={{ marginLeft: 6 }}>
          Confirm
        </button>
        <button type="button" onClick={cancelEdit}>
          Cancel
        </button>
      </>
    ) : null;

  const hasListed = colored.length > 0 || rows.length > 0;

  return (
    <div className="add-letters" style={{ margin: '6px 0' }}>
      {flipped.length > 0 && (
        <div className="flipped-letters" aria-label="Flipped Letters" style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Flipped Letters</div>
          {flipped.map((r, ri) => (
            <div key={r.key} style={{ display: 'flex', gap: 2, marginBottom: 2, alignItems: 'center' }}>
              {r.cells.map((cell, ci) => editableCell('flipped', cell, ri, ci))}
              {editButtons('flipped', ri)}
            </div>
          ))}
        </div>
      )}
      {hasListed && (
        <div aria-label="Colors you set" style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>Colors you set</div>
          {colored.map((g, i) => readOnlyRow(g, 'c' + i))}
          {rows.map((r, ri) => (
            <div key={'r' + ri} style={{ display: 'flex', gap: 2, marginBottom: 2, alignItems: 'center' }}>
              {r.map((cell, ci) => editableCell('letters', cell, ri, ci))}
              {editButtons('letters', ri)}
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
                  if (i === 4) confirmNew();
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
        <button type="button" onClick={confirmNew} disabled={stage === 'typing' && !anyLetters} style={{ marginLeft: 6 }}>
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