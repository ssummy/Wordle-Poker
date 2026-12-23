import { useState } from 'react';
import { normalizeLetters } from '@wordle/shared';

/** Lists longer than this collapse into a dropdown. */
const COLLAPSE_AFTER = 5;

export interface EliminationListProps {
  eliminated: ReadonlySet<string>;
  /** Returns an error message (for example a conflict) or null on success. */
  onAdd: (text: string) => string | null;
  onRemove: (letter: string) => void;
}

/** Eliminated_Letters shown as grey boxes, with a text box to add more (Req 6.1-6.3). */
export function EliminationList({ eliminated, onAdd, onRemove }: EliminationListProps) {
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const letters = [...eliminated].sort();

  const chips = (
    <ul
      aria-label="Eliminated letters"
      style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 4 }}
    >
      {letters.map((l) => (
        <li key={l}>
          <button
            type="button"
            title="Click to restore this letter"
            aria-label={`Restore ${l.toUpperCase()}`}
            onClick={() => onRemove(l)}
            style={{
              width: 28,
              height: 28,
              padding: 0,
              border: 'none',
              borderRadius: 0,
              background: '#787c7e',
              color: '#fff',
              fontWeight: 700,
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            {l}
          </button>
        </li>
      ))}
    </ul>
  );
  const submit = () => {
    const err = onAdd(text);
    setMessage(err);
    if (!err) setText('');
  };

  return (
    <div className="elimination-list">
      {letters.length > COLLAPSE_AFTER ? (
        <details
          className="eliminated-dropdown"
          onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary>Eliminated letters ({letters.length})</summary>
          {open && (
            <div
              style={{
                height: 80,
                minHeight: 40,
                maxHeight: '60vh',
                overflow: 'auto',
                resize: 'vertical',
                border: '1px solid var(--border, #888)',
                borderRadius: 4,
                padding: 4,
              }}
            >
              {chips}
            </div>
          )}
        </details>
      ) : (
        chips
      )}
      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
        <input
          type="text"
          aria-label="Letters to eliminate"
          value={text}
          // Non a-z characters are dropped and the box stays open (Req 6.6).
          onChange={(e) => setText(normalizeLetters(e.target.value).join(''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
          style={{ width: 80 }}
        />
        <button type="button" onClick={submit}>
          Eliminate
        </button>
      </div>
      {message && (
        <div role="alert" className="hud-error">
          {message}
        </div>
      )}
    </div>
  );
}
