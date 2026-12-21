import { useEffect, useRef, useState } from 'react';
import type { RoomView } from '@wordle/shared';
import { CenterBoard } from './CenterBoard';
import { interpolate } from './interpolate';
import { RejoinButton } from './RejoinButton';
import { Seat } from './Seat';
import { TurnTimer } from './TurnTimer';

export interface PokerTableProps {
  view: RoomView;
  onRejoin: () => void;
  /** Row being typed by the viewer when it is their turn. */
  current?: string;
  message?: string | null;
}

/** Regular octagon as a percentage polygon. */
const OCTAGON = 'polygon(29.3% 0, 70.7% 0, 100% 29.3%, 100% 70.7%, 70.7% 100%, 29.3% 100%, 0 70.7%, 0 29.3%)';

/** Seat anchor points (percent of the table box), one per flat edge, centered on the frame band that surrounds the felt. Index 0 is the top edge, then clockwise. */
const EDGE_MIDS: [number, number][] = [[50, 0], [85.36, 14.64], [100, 50], [85.36, 85.36], [50, 100], [14.64, 85.36], [0, 50], [14.64, 14.64]];
const SLOTS = EDGE_MIDS.map(([x, y]) => [50 + (x - 50) * 0.955, 50 + (y - 50) * 0.955] as const);

/** Re-render interval for interpolation; well under the 1 second requirement (Req 18.8). */
const TICK_MS = 250;

/** Vertical poker table. Req 10.1-10.4, 10.6-10.10, 11.6, 18.6-18.8, 18.14, 18.15. */
export function PokerTable({ view, onRejoin, current, message }: PokerTableProps) {
  const receivedAt = useRef(performance.now());
  const [now, setNow] = useState(receivedAt.current);

  // A new snapshot resets the interpolation base.
  useEffect(() => {
    receivedAt.current = performance.now();
    setNow(receivedAt.current);
  }, [view]);

  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const { turnSecondsLeft, banks } = interpolate(view, now - receivedAt.current);
  const seats = [...view.players].sort((a, b) => a.seat - b.seat);
  const active = seats.find((p) => p.id === view.activeId) ?? null;
  const timerAtZero = active !== null && view.phase === 'inRound' && turnSecondsLeft <= 0;
  const waiting = view.you.status === 'waitingRejoin';

  // Seats sit on different flat edges of the octagon, spread evenly. Two players land left and right.
  const n = seats.length;
  const slotOf = (i: number) => (2 + Math.round((i * 8) / Math.max(n, 1))) % 8;

  return (
    <div className="poker-table" data-testid="poker-table" style={{ width: '100%' }}>
      <div
        className="table-frame"
        style={{
          position: 'relative',
          width: 'min(calc(100% - 150px), 900px)',
          aspectRatio: '1 / 1',
          // Shifted up and left so the top-left panel sits just clear of the top-left seat.
          margin: '90px 0 90px max(0px, calc(245px - 0.1623 * min(100% - 150px, 900px)))',
        }}
      >
        <div
          className="table-frame-bg"
          style={{ position: 'absolute', inset: 0, background: '#3a3a3e', clipPath: OCTAGON }}
        />
        <div
          className="table-felt"
          style={{ position: 'absolute', inset: '4.5%', background: '#1f6b3a', clipPath: OCTAGON }}
        />
        {seats.map((p, i) => {
          const [x, y] = SLOTS[slotOf(i)];
          return (
            <div
              key={p.id}
              className="table-seat"
              style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
            >
              <Seat
                player={p}
                active={p.id === view.activeId}
                isYou={p.id === view.you.id}
                bankSeconds={banks[p.id]}
                bankCountingDown={timerAtZero}
              />
            </div>
          );
        })}
        <div
          className="table-center"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            color: '#fff',
          }}
        >
          {active && view.phase === 'inRound' && (
            <>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                {active.id === view.you.id ? 'Your turn' : `${active.name}'s turn`}
              </div>
              <TurnTimer turnSecondsLeft={turnSecondsLeft} bankSeconds={banks[active.id]} />
            </>
          )}
          <div
            className="center-highlight"
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 10,
              background: 'rgba(0,0,0,0.35)',
              boxShadow: '0 0 0 3px #ffd54a, 0 0 22px rgba(255,213,74,0.55)',
            }}
          >
            <CenterBoard player={active} current={current} message={message} />
          </div>
        </div>
      </div>
      {(view.rejoinVisible || waiting) && <RejoinButton waiting={waiting} onRejoin={onRejoin} />}
    </div>
  );
}