import { memo } from 'react';
import { formatBank } from '@wordle/shared';
import type { RoomView } from '@wordle/shared';
import { MiniBoard } from './MiniBoard';
import { PokerChip } from './PokerChip';
import { Spotlight } from './Spotlight';

export interface SeatProps {
  player: RoomView['players'][number];
  active: boolean;
  isYou: boolean;
  /** Interpolated Time_Bank in seconds. */
  bankSeconds: number;
  /** True while the active Player's Turn_Timer is at zero (Req 18.7). */
  bankCountingDown: boolean;
  /** The viewer's face-up letters, passed only for the viewer's own Seat. */
  faceUp?: ReadonlySet<string>;
}

/** One Player's Seat. Req 10.3, 10.4, 10.7, 10.9, 10.10, 18.6, 18.7. */
export const Seat = memo(function Seat({ player, active, isYou, bankSeconds, bankCountingDown, faceUp }: SeatProps) {
  const eliminated = player.status !== 'active';
  const highlight = active && bankCountingDown;
  return (
    <div
      className={`seat${active ? ' seat-active' : ''}${eliminated ? ' seat-eliminated' : ''}${
        player.connected ? '' : ' seat-disconnected'
      }`}
      data-testid={`seat-${player.id}`}
      style={{
        position: 'relative',
        padding: 8,
        borderRadius: 8,
        border: '1px solid rgba(255,255,255,0.35)',
        background: 'rgba(0,0,0,0.4)',
        color: '#fff',
        opacity: eliminated ? 0.6 : 1,
        textAlign: 'center',
      }}
    >
      {active && <Spotlight />}
      <div className="seat-name" style={{ fontWeight: 700 }}>
        {player.name}
        {isYou ? ' (you)' : ''}
      </div>
      <MiniBoard rows={player.board} faceUp={isYou ? faceUp : undefined} />
      {player.roundsWon > 0 && (
        // Sits behind the seat, with about half of it peeking out.
        // --chip-x and --chip-y point from the seat toward the table center, where the green felt is.
        <span
          style={{
            position: 'absolute',
            left: 'calc(50% + var(--chip-x, 0) * 46% - 24px)',
            top: 'calc(50% + var(--chip-y, 1) * 46% - 24px)',
            zIndex: -1,
            lineHeight: 0,
          }}
        >
          <PokerChip count={player.roundsWon} size={48} />
        </span>
      )}
      <div
        className={`seat-bank${highlight ? ' bank-countdown' : ''}`}
        aria-label="Time bank"
        style={highlight ? { color: '#fff', background: '#c0392b', fontWeight: 700, borderRadius: 4 } : undefined}
      >
        {formatBank(bankSeconds)}
      </div>
      {!player.connected && (
        <span className="badge badge-disconnected" style={{ color: '#e67e22' }}>
          Disconnected
        </span>
      )}
      {eliminated && (
        <span className="badge badge-eliminated" style={{ color: '#e74c3c', marginLeft: 4 }}>
          Eliminated
        </span>
      )}
    </div>
  );
});
