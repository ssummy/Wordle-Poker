import { memo } from 'react';
import type { Pattern, RoomView } from '@wordle/shared';
import { Board } from '../Board';

export interface CenterBoardProps {
  player: RoomView['players'][number] | null;
  /** Letters being typed by the Active_Player when the viewer is that player. */
  current?: string;
  /** Transient error such as "not in word list". */
  message?: string | null;
  /** The viewer's face-up letters, set only when the viewer is the one shown. */
  faceUp?: ReadonlySet<string>;
  /** Active Penalty Card letter; shown as a red card beside the first row. */
  penaltyLetter?: string | null;
}

/** The Active_Player's Board in the middle of the table, masked per visibility. Req 10.6, 10.8. */
export const CenterBoard = memo(function CenterBoard({ player, current = '', message = null, faceUp, penaltyLetter = null }: CenterBoardProps) {
  if (!player) return <div className="center-board center-empty" />;
  const guesses = player.board.map((row) => ({
    // Hidden letters render as blank tiles.
    word: row.tiles.map((t) => t.letter ?? ' ').join(''),
    pattern: row.tiles.map((t) => t.color) as Pattern,
  }));
  return (
    <div className="center-board" data-testid="center-board" aria-label={`${player.name}'s board`}>
      <Board guesses={guesses} current={current} state={player.boardState} message={message}
        faceUp={faceUp}
        firstRowAccessory={
          penaltyLetter ? (
            <span
              className="penalty-card"
              aria-label={'Penalty card ' + penaltyLetter.toUpperCase()}
              title="Penalty Card: playing this letter on a first guess lets the next player flip one of your cards"
              style={{
                width: 38,
                height: 52,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#c0392b',
                color: '#fff',
                border: '2px solid #7f1d14',
                borderRadius: 5,
                boxSizing: 'border-box',
                fontWeight: 700,
                fontSize: 24,
                textTransform: 'uppercase',
                boxShadow: '0 1px 4px rgba(0,0,0,.5)',
              }}
            >
              {penaltyLetter}
            </span>
          ) : undefined
        }
      />
    </div>
  );
});
