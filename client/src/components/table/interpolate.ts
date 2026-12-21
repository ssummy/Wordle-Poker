import type { RoomView } from '@wordle/shared';

export interface Interpolated {
  /** Turn_Timer seconds left, counted down from the snapshot. */
  turnSecondsLeft: number;
  /** Time_Bank per Player id, with the active Player's overtime subtracted. */
  banks: Record<string, number>;
}

/**
 * Smooths values between server snapshots (Req 18.8). `elapsedMs` is the time since the
 * snapshot arrived. The snapshot bank is already reduced at snapshot time, so only the
 * overtime accrued after the snapshot is subtracted (Req 18.3, 18.4).
 */
export function interpolate(view: RoomView, elapsedMs: number): Interpolated {
  const elapsed = Math.max(0, elapsedMs) / 1000;
  const running = view.phase === 'inRound' && view.activeId !== null;
  const turnSecondsLeft = running ? Math.max(0, view.turnSecondsLeft - elapsed) : view.turnSecondsLeft;
  const overtime = running ? Math.max(0, elapsed - view.turnSecondsLeft) : 0;
  const banks: Record<string, number> = {};
  for (const p of view.players) {
    banks[p.id] = p.id === view.activeId ? Math.max(0, p.bankSeconds - overtime) : p.bankSeconds;
  }
  return { turnSecondsLeft, banks };
}
