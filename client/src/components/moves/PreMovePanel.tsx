import { useState } from 'react';
import { validateGuess, type ConditionalMove, type RoomView } from '@wordle/shared';

export interface PreMovePanelProps {
  you: RoomView['you'];
  /** True when it is this Player's turn. Queueing is only for waiting Players (Req 14.1, 15.1). */
  isActive: boolean;
  dictionary: readonly string[] | ReadonlySet<string>;
  /** Returns an error message from the server or null/void on success. */
  onQueuePreMove: (word: string) => string | null | void;
  onCancelPreMove: () => void;
  onOpenConditionGrid: () => void;
  onCancelConditionalMove: (id: string) => void;
  /** Optional priority reordering. Buttons render only when provided. */
  onMoveConditional?: (id: string, direction: -1 | 1) => void;
}

const describe = (m: ConditionalMove): string => {
  const reqs = m.requirements
    .map((r) => `#${r.position + 1}${r.letter ? ` ${r.letter.toUpperCase()}` : ''}${r.color ? ` ${r.color}` : ''}`)
    .join(', ');
  return `${reqs || 'always'} → ${m.guess.toUpperCase()}`;
};

/**
 * Pre_Move and Conditional_Move queue. Queue controls are disabled for eliminated Players
 * (Req 14.7, 15.12, 18.13) and for the Active_Player.
 */
export function PreMovePanel({
  you,
  isActive,
  dictionary,
  onQueuePreMove,
  onCancelPreMove,
  onOpenConditionGrid,
  onCancelConditionalMove,
  onMoveConditional,
}: PreMovePanelProps) {
  const [word, setWord] = useState('');
  const [error, setError] = useState<string | null>(null);
  const eliminated = you.status === 'eliminated';
  const disabled = eliminated || isActive;

  const queue = () => {
    const checked = validateGuess(word, dictionary);
    if (!checked.ok) {
      setError(checked.error.message);
      return;
    }
    const result = onQueuePreMove(word);
    if (typeof result === 'string') setError(result);
    else {
      setError(null);
      setWord('');
    }
  };

  return (
    <section className="pre-move-panel" aria-label="Queued moves">
      <h3>Queued moves</h3>
      {eliminated && <p role="status">You are eliminated. Moves cannot be queued.</p>}
      <div className="pre-move">
        {you.preMove ? (
          <div>
            Pre-move: <strong>{you.preMove.toUpperCase()}</strong>{' '}
            <button type="button" onClick={onCancelPreMove} disabled={eliminated}>
              Cancel pre-move
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!disabled) queue();
            }}
          >
            <input
              type="text"
              maxLength={5}
              aria-label="Pre-move word"
              disabled={disabled}
              value={word}
              onChange={(e) => {
                setError(null);
                setWord(e.target.value.toLowerCase().replace(/[^a-z]/g, ''));
              }}
            />{' '}
            <button type="submit" disabled={disabled}>
              Queue pre-move
            </button>
          </form>
        )}
        {error && (
          <div role="alert" className="move-error">
            {error}
          </div>
        )}
      </div>
      <div className="conditional-moves">
        <button type="button" disabled={disabled} onClick={onOpenConditionGrid}>
          Add conditional move
        </button>
        <ol aria-label="Conditional moves in priority order">
          {you.conditionalMoves.map((m, i) => (
            <li key={m.id}>
              {describe(m)}{' '}
              {onMoveConditional && (
                <>
                  <button
                    type="button"
                    aria-label={`Raise priority of move ${i + 1}`}
                    disabled={eliminated || i === 0}
                    onClick={() => onMoveConditional(m.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Lower priority of move ${i + 1}`}
                    disabled={eliminated || i === you.conditionalMoves.length - 1}
                    onClick={() => onMoveConditional(m.id, 1)}
                  >
                    ↓
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={`Cancel conditional move ${i + 1}`}
                disabled={eliminated}
                onClick={() => onCancelConditionalMove(m.id)}
              >
                Cancel
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
