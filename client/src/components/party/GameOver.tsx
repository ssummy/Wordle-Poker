import type { RoomView, StatLine } from '@wordle/shared';

const SHOWN_AS_COUNT = new Set(['totalEliminated', 'green', 'yellow', 'grey', 'faceUp']);

function formatStat(line: StatLine): string {
  if (line.value === null) return 'n/a';
  return SHOWN_AS_COUNT.has(line.key) ? String(Math.round(line.value)) : (Math.round(line.value * 10) / 10).toFixed(1);
}

/** Shown after the Host ends the game: this Player's awards and stats. */
export function GameOver({ view }: { view: RoomView }) {
  const result = view.result;
  return (
    <section className="game-over" aria-label="Game over" style={{ textAlign: 'center', margin: '16px auto', maxWidth: 480 }}>
      <h2>Game over</h2>
      <h3>Your awards</h3>
      {result && result.awards.length > 0 ? (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 16px' }}>
          {result.awards.map((a) => (
            <li
              key={a}
              style={{
                margin: '6px auto',
                padding: '6px 12px',
                width: 'fit-content',
                borderRadius: 6,
                background: '#c0392b',
                color: '#fff',
                fontWeight: 700,
              }}
            >
              {a}
            </li>
          ))}
        </ul>
      ) : (
        <p>No awards this time.</p>
      )}
      <h3>Your stats</h3>
      <table style={{ margin: '0 auto', textAlign: 'left', borderCollapse: 'collapse' }}>
        <tbody>
          {(result?.stats ?? []).map((s) => (
            <tr key={s.key}>
              <td style={{ padding: '3px 16px 3px 0' }}>{s.label}</td>
              <td style={{ padding: '3px 0', fontWeight: 700, textAlign: 'right' }}>{formatStat(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}