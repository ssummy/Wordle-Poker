import { useEffect, useRef, useState, memo } from 'react';
import { DEFAULT_REVEALED, largestRemainderPercentages, type Pie, type RoomView } from '@wordle/shared';
import { LetterPie } from '../hud/LetterPie';

export interface FaceUpLettersProps {
  /** Every Player's board and face-up letters as the viewer sees them. */
  players: RoomView['players'];
  /** The viewing Player, labelled "(you)" in the list. */
  viewerId: string;
  /** Whose letters show by default: the Player whose turn it is. */
  ownerId: string;
  /** This Round's Penalty Card letter. Null in Round 1, when no flips apply. */
  penaltyLetter?: string | null;
  /** Bigger and centered, for when the panel sits at the top-center of the table. */
  large?: boolean;
  /** Round 1: shows the free letters as a green banner. */
  roundOne?: boolean;
}

/** Row width in pixels. It runs right to just above the top-left Player's mini board. The pies shrink if needed so every letter fits on one line. */
const PANEL_WIDTH = 300;

/** Colors this letter has received on every tile the viewer can see. No counts means unused. */
function pieFor(letter: string, players: RoomView['players']): Pie {
  const counts = { grey: 0, yellow: 0, green: 0 };
  for (const p of players) {
    for (const row of p.board) {
      for (const t of row.tiles) if (t.letter === letter) counts[t.color] += 1;
    }
  }
  const total = counts.grey + counts.yellow + counts.green;
  const [grey, yellow, green] = total === 0 ? [0, 0, 0] : largestRemainderPercentages([counts.grey, counts.yellow, counts.green]);
  return { grey, yellow, green, counts };
}

/**
 * A Player's face-up letters as small pies on one line. The arrow beside the name opens a list of
 * Players to look at instead; by default the panel follows whoever's turn it is.
 */
export const FaceUpLetters = memo(function FaceUpLetters({ players, viewerId, ownerId, penaltyLetter = null, large = false, roundOne = false }: FaceUpLettersProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);

  // Close the list when clicking elsewhere or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const owner = players.find((p) => p.id === pickedId) ?? players.find((p) => p.id === ownerId) ?? players[0];
  if (!owner) return null;
  const letters = [...owner.revealed]; // kept in the order they were played
  const gap = 3;
  const width = large ? 320 : PANEL_WIDTH;
  const size = Math.max(16, Math.min(large ? 44 : 30, Math.floor((width - gap * Math.max(letters.length - 1, 0)) / Math.max(letters.length, 1))));

  return (
    <section ref={rootRef} className="face-up-letters" aria-label="Face Up Letters" style={{ textAlign: large ? 'center' : 'left', position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, justifyContent: large ? 'center' : undefined }}>
        {!roundOne && (
          <button
            type="button"
            aria-label="Choose a player"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            style={{ padding: '0 6px', lineHeight: '22px', flexShrink: 0 }}
          >
            {open ? '▴' : '▾'}
          </button>
        )}
        <h3 style={{ margin: 0, fontSize: large ? 18 : 14, lineHeight: '22px' }}>
          {roundOne ? 'Face Up Letters' : owner.name + "'s Face Up Letters"}
        </h3>
      </div>
      {open && !roundOne && (
        <ul
          role="listbox"
          aria-label="Players"
          style={{
            position: 'absolute',
            top: 28,
            left: 0,
            zIndex: 20,
            margin: 0,
            padding: 4,
            listStyle: 'none',
            minWidth: 150,
            background: 'var(--dialog-bg, #2d2d30)',
            border: '1px solid var(--border, #888)',
            borderRadius: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,.5)',
          }}
        >
          {pickedId !== null && (
            <li role="option" aria-selected={false}>
              <button type="button" style={{ width: '100%', textAlign: 'left' }} onClick={() => { setPickedId(null); setOpen(false); }}>
                Follow current turn
              </button>
            </li>
          )}
          {players.map((p) => (
            <li key={p.id} role="option" aria-selected={p.id === owner.id}>
              <button
                type="button"
                style={{ width: '100%', textAlign: 'left', fontWeight: p.id === owner.id ? 700 : 400 }}
                onClick={() => {
                  setPickedId(p.id === ownerId ? null : p.id);
                  setOpen(false);
                }}
              >
                {p.name}
                {p.id === viewerId ? ' (you)' : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
      {roundOne && (
        <div className="round-one-letters" aria-label="Free letters for round 1" style={{ fontSize: large ? 34 : 26 }}>
          {DEFAULT_REVEALED.join(' ').toUpperCase()}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'nowrap', gap, marginTop: 6, justifyContent: large ? 'center' : undefined }}>
        {letters.length === 0 && <span style={{ opacity: 0.6 }}>none</span>}
        {letters.map((l) => (
          <LetterPie key={l} letter={l} pie={pieFor(l, players)} unit="tiles" emptyFill="#ffffff" size={size} />
        ))}
      </div>
      {penaltyLetter && (
        <div className="penalty-card" style={{ marginTop: 10 }}>
          <h3 style={{ margin: '0 0 2px', fontSize: 16 }}>Penalty Card!</h3>
          <p style={{ margin: '0 0 6px', fontSize: 12, lineHeight: 1.3, maxWidth: 260, marginLeft: large ? 'auto' : undefined, marginRight: large ? 'auto' : undefined }}>
            Play this card and the next player gets to flip one of your cards over.
          </p>
          <span
            aria-label={'Penalty card ' + penaltyLetter.toUpperCase()}
            style={{
              width: 36,
              height: 44,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#c0392b',
              color: '#fff',
              border: '2px solid #7f1d14',
              borderRadius: 5,
              fontWeight: 700,
              fontSize: 20,
              textTransform: 'uppercase',
              boxShadow: '0 1px 4px rgba(0,0,0,.5)',
            }}
          >
            {penaltyLetter}
          </span>
        </div>
      )}
    </section>
  );
});
