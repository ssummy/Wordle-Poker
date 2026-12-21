import type { Pattern, RoomView } from '@wordle/shared';
import { Board } from '../Board';

export interface CenterBoardProps {
  player: RoomView['players'][number] | null;
  /** Letters being typed by the Active_Player when the viewer is that player. */
  current?: string;
  /** Transient error such as "not in word list". */
  message?: string | null;
}

/** The Active_Player's Board in the middle of the table, masked per visibility. Req 10.6, 10.8. */
export function CenterBoard({ player, current = '', message = null }: CenterBoardProps) {
  if (!player) return <div className="center-board center-empty" />;
  const guesses = player.board.map((row) => ({
    // Hidden letters render as blank tiles.
    word: row.tiles.map((t) => t.letter ?? ' ').join(''),
    pattern: row.tiles.map((t) => t.color) as Pattern,
  }));
  return (
    <div className="center-board" data-testid="center-board" aria-label={`${player.name}'s board`}>
      <Board guesses={guesses} current={current} state={player.boardState} message={message} />
    </div>
  );
}
