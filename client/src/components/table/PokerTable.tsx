import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  /** The Penalty Card letter while it is active, otherwise null. */
  penaltyLetter?: string | null;
  /** Shown at the top-center seat position. Pass it only when no player sits there. */
  topCenter?: ReactNode;
}

/** Regular octagon as a percentage polygon. */
const OCTAGON = 'polygon(29.3% 0, 70.7% 0, 100% 29.3%, 100% 70.7%, 70.7% 100%, 29.3% 100%, 0 70.7%, 0 29.3%)';

/** Seat anchor points (percent of the table box), one per flat edge, centered on the frame band that surrounds the felt. Index 0 is the top edge, then clockwise. */
const EDGE_MIDS: [number, number][] = [[50, 0], [85.36, 14.64], [100, 50], [85.36, 85.36], [50, 100], [14.64, 85.36], [0, 50], [14.64, 14.64]];
const SLOTS = EDGE_MIDS.map(([x, y]) => [50 + (x - 50) * 0.955, 50 + (y - 50) * 0.955] as const);

/** Which of the 8 table edges seat number i of 
 sits on. 0 is the top edge, then clockwise. */
export function seatSlot(i: number, n: number): number {
  return (2 + Math.round((i * 8) / Math.max(n, 1))) % 8;
}

/** True when nobody sits on the top edge of the table with 
 players. */
export function topSeatFree(n: number): boolean {
  return n > 0 && !Array.from({ length: n }, (_, i) => seatSlot(i, n)).includes(0);
}

/** Smallest gap, in pixels, left between the center board and a seat. */
const SEAT_GAP = 4;
/** The center board never shrinks below this fraction of its natural size. */
const MIN_CENTER_SCALE = 0.3;

/** Re-render interval for interpolation; well under the 1 second requirement (Req 18.8). */
const TICK_MS = 250;

/** Vertical poker table. Req 10.1-10.4, 10.6-10.10, 11.6, 18.6-18.8, 18.14, 18.15. */
export function PokerTable({ view, onRejoin, current, message, penaltyLetter = null, topCenter }: PokerTableProps) {
  const receivedAt = useRef(performance.now());
  const [now, setNow] = useState(receivedAt.current);
  const frameRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const [centerScale, setCenterScale] = useState(1);
  // Bumped when the window is resized or the fonts finish loading, which can change sizes.
  const [layoutTick, setLayoutTick] = useState(0);
  useEffect(() => {
    const bump = () => setLayoutTick((n) => n + 1);
    window.addEventListener('resize', bump);
    void document.fonts?.ready.then(bump);
    return () => window.removeEventListener('resize', bump);
  }, []);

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
  const faceUp = useMemo(() => new Set(view.you.revealed), [view.you.revealed]);

  // Seats sit on different flat edges of the octagon, spread evenly. Two players land left and right.
  const n = seats.length;
  const slotOf = (i: number) => seatSlot(i, n);

  // When the table gets small (zoomed in or a narrow window) the seats close in on the center board.
  // Shrink the center board just enough that it touches the nearest seats without overlapping them.
  // Changes only when something that affects sizes or positions changes, not on every clock tick.
  const layoutKey = JSON.stringify([
    view.phase,
    view.activeId,
    seats.map((p) => [p.id, p.name, p.status, p.connected, p.board.length, p.roundsWon]),
  ]);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const center = centerRef.current;
    if (!frame || !center) return;
    if (getComputedStyle(center).position !== 'absolute') {
      setCenterScale(1); // narrow screens stack the layout instead
      return;
    }
    const size = frame.clientWidth;
    const halfW = center.offsetWidth / 2;
    const halfH = center.offsetHeight / 2;
    let scale = 1;
    frame.querySelectorAll<HTMLElement>('.table-seat').forEach((el) => {
      const [x, y] = SLOTS[Number(el.dataset.slot)];
      const dx = Math.abs((x / 100) * size - size / 2);
      const dy = Math.abs((y / 100) * size - size / 2);
      // The boxes do not overlap once they are apart on either axis.
      const fitX = (dx - el.offsetWidth / 2 - SEAT_GAP) / halfW;
      const fitY = (dy - el.offsetHeight / 2 - SEAT_GAP) / halfH;
      scale = Math.min(scale, Math.max(fitX, fitY));
    });
    const next = Math.max(MIN_CENTER_SCALE, Math.min(1, scale));
    setCenterScale((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
  }, [layoutKey, message, penaltyLetter, topCenter !== undefined, layoutTick]);

  return (
    <div className="poker-table" data-testid="poker-table" style={{ width: '100%' }}>
      <div
        ref={frameRef}
        className="table-frame"
        style={{
          position: 'relative',
          width: 'min(calc(100% - 150px), 665px)',
          aspectRatio: '1 / 1',
          // Shifted up and left so the top-left panel sits just clear of the top-left seat.
          margin: '90px 0 90px max(0px, calc(245px - 0.1623 * min(100% - 150px, 665px)))',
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
          // Direction from this seat toward the center, scaled so its larger component is 1.
          const away = Math.max(Math.abs(50 - x), Math.abs(50 - y)) || 1;
          const chipDir = { '--chip-x': (50 - x) / away, '--chip-y': (50 - y) / away };
          return (
            <div
              key={p.id}
              className="table-seat"
              data-slot={slotOf(i)}
              style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', width: 'max-content', ...chipDir } as React.CSSProperties}
            >
              <Seat
                player={p}
                active={p.id === view.activeId}
                isYou={p.id === view.you.id}
                bankSeconds={banks[p.id]}
                bankCountingDown={timerAtZero}
                faceUp={faceUp}
              />
            </div>
          );
        })}
        {topCenter && (
          // Takes the place of the missing top seat, and the center board makes room for it.
          <div
            className="table-seat table-top-center"
            data-slot={0}
            style={{
              position: 'absolute',
              left: SLOTS[0][0] + '%',
              top: SLOTS[0][1] + '%',
              transform: 'translate(-50%, -50%)',
              width: 320,
              zIndex: 5,
            }}
          >
            {topCenter}
          </div>
        )}
        <div
          ref={centerRef}
          className="table-center"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 'max-content',
            transform: `translate(-50%, -50%) scale(${centerScale})`,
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
            <CenterBoard
              player={active}
              current={current}
              message={message}
              penaltyLetter={penaltyLetter}
              faceUp={active?.id === view.you.id ? faceUp : undefined}
            />
          </div>
        </div>
      </div>
      {(view.rejoinVisible || waiting) && <RejoinButton waiting={waiting} onRejoin={onRejoin} />}
    </div>
  );
}
