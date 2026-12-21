import { largestRemainderPercentages, type Pie, type RoomView } from '@wordle/shared';
import { LetterPie } from '../hud/LetterPie';

export interface FaceUpLettersProps {
  /** Name of the Player whose face-up letters are shown (the current Player). */
  ownerName: string;
  /** That Player's Revealed_Letters this Round. */
  letters: readonly string[];
  /** Every Player's board as the viewer sees it; tile letters are present only where face up. */
  players: RoomView['players'];
  /** This Round's Penalty Card letter. Null in Round 1, when no flips apply. */
  penaltyLetter?: string | null;
}

/** Colors this letter has received on every tile the viewer can see. White (no counts) means unused. */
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

function FaceUpPie({ letter, players }: { letter: string; players: RoomView['players'] }) {
  return <LetterPie letter={letter} pie={pieFor(letter, players)} unit="tiles" emptyFill="#ffffff" />;
}

/** Panel of the viewer's face-up letters, each filled with a pie of how that letter has scored so far. */
export function FaceUpLetters({ ownerName, letters, players, penaltyLetter = null }: FaceUpLettersProps) {
  const sorted = [...letters].sort();
  return (
    <section className="face-up-letters" aria-label="Face Up Letters" style={{ textAlign: 'left' }}>
      <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{ownerName}&apos;s Face Up Letters</h3>
      <details className="face-up-dropdown">
        <summary>Letters ({sorted.length})</summary>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {sorted.length === 0 && <span style={{ opacity: 0.6 }}>none</span>}
          {sorted.map((l) => (
            <FaceUpPie key={l} letter={l} players={players} />
          ))}
        </div>
      </details>      {penaltyLetter && (
        <div className="penalty-card" style={{ marginTop: 10 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Penalty Card!</h3>
          <span
            aria-label={"Penalty card " + penaltyLetter.toUpperCase()}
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
}