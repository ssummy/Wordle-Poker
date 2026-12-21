import { useState } from 'react';
import { validateGuess, type Color, type ConditionalMove, type MaskedTile, type TileReq } from '@wordle/shared';

export interface ConditionGridProps {
  /** Name of the preceding Player, whose masked board is shown (Req 15.2). */
  precedingName: string;
  /** The preceding Player's masked board rows (RoomView players[].board). */
  precedingBoard: readonly { tiles: readonly MaskedTile[] }[];
  dictionary: readonly string[] | ReadonlySet<string>;
  /** Eliminated Players cannot queue Conditional_Moves (Req 15.12). */
  disabled?: boolean;
  /** Called with the new move. Returns an error message from the server or null on success. */
  onConfirm: (move: ConditionalMove) => string | null | void;
  onCancel: () => void;
  /** Id factory, overridable for tests. */
  makeId?: () => string;
}

type ColorChoice = Color | '';

const COLORS: { value: ColorChoice; label: string }[] = [
  { value: '', label: 'any color' },
  { value: 'green', label: 'green' },
  { value: 'yellow', label: 'yellow' },
  { value: 'grey', label: 'grey' },
];

const BG: Record<Color, string> = { green: '#538d4e', yellow: '#b59f3b', grey: '#3a3a3c' };

const defaultId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Modal showing the preceding Player's masked board with per-tile letter and color entry,
 * plus a Guess field. Builds a Conditional_Move (Req 15.1-15.4, 15.9). Cancel discards the draft.
 */
export function ConditionGrid({
  precedingName,
  precedingBoard,
  dictionary,
  disabled = false,
  onConfirm,
  onCancel,
  makeId = defaultId,
}: ConditionGridProps) {
  const [letters, setLetters] = useState<string[]>(['', '', '', '', '']);
  const [colors, setColors] = useState<ColorChoice[]>(['', '', '', '', '']);
  const [guess, setGuess] = useState('');
  const [error, setError] = useState<string | null>(null);

  const setAt = <T,>(arr: T[], i: number, v: T) => arr.map((x, j) => (j === i ? v : x));

  const confirm = () => {
    if (disabled) return;
    const checked = validateGuess(guess, dictionary);
    if (!checked.ok) {
      setError(checked.error.message);
      return;
    }
    const requirements: TileReq[] = [];
    for (let p = 0; p < 5; p++) {
      if (!letters[p] && !colors[p]) continue;
      const req: TileReq = { position: p };
      if (letters[p]) req.letter = letters[p];
      if (colors[p]) req.color = colors[p] as Color;
      requirements.push(req);
    }
    const result = onConfirm({ id: makeId(), requirements, guess });
    if (typeof result === 'string') setError(result);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Condition grid"
      className="condition-grid"
      style={{
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        background: '#fff',
        color: '#111',
        border: '1px solid #888',
        borderRadius: 6,
        padding: 16,
        zIndex: 100,
        minWidth: 340,
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <h3 style={{ marginTop: 0 }}>If {precedingName}&apos;s board shows…</h3>
      <div className="condition-board" aria-label={`${precedingName}'s board`} style={{ display: 'grid', gap: 3 }}>
        {precedingBoard.length === 0 && <div>No guesses yet.</div>}
        {precedingBoard.map((row, r) => (
          <div key={r} style={{ display: 'flex', gap: 3 }}>
            {row.tiles.map((t, c) => (
              <div
                key={c}
                data-color={t.color}
                style={{
                  width: 32,
                  height: 32,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  background: BG[t.color],
                }}
              >
                {t.letter ?? ''}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p style={{ margin: '8px 0 4px' }}>Condition on their latest guess (leave blank to ignore a tile):</p>
      <div style={{ display: 'flex', gap: 4 }}>
        {[0, 1, 2, 3, 4].map((p) => (
          <div key={p} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <input
              type="text"
              maxLength={1}
              style={{ width: 32, textAlign: 'center', textTransform: 'uppercase' }}
              aria-label={`Letter ${p + 1}`}
              disabled={disabled}
              value={letters[p]}
              onChange={(e) => {
                setError(null);
                setLetters(setAt(letters, p, e.target.value.toLowerCase().replace(/[^a-z]/g, '')));
              }}
            />
            <select
              aria-label={`Color ${p + 1}`}
              disabled={disabled}
              value={colors[p]}
              onChange={(e) => {
                setError(null);
                setColors(setAt(colors, p, e.target.value as ColorChoice));
              }}
            >
              {COLORS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <label style={{ display: 'block', marginTop: 8 }}>
        Then guess{' '}
        <input
          type="text"
          maxLength={5}
          aria-label="Guess"
          disabled={disabled}
          value={guess}
          onChange={(e) => {
            setError(null);
            setGuess(e.target.value.toLowerCase().replace(/[^a-z]/g, ''));
          }}
        />
      </label>
      {error && (
        <div role="alert" className="move-error">
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" disabled={disabled} onClick={confirm}>
          Save condition
        </button>
      </div>
    </div>
  );
}
