// Pure time accounting for Party_Mode (Req 11.6, 18.3-18.6).
// Timestamps are in milliseconds. Durations returned are in seconds.

export const TURN_SECONDS = 60;
export const BANK_SECONDS = 213;

export interface TurnClock {
  turnStartedAt: number;
  submittedAt: number | null;
}

/** Seconds elapsed in the turn, frozen at submission. Never negative. */
function elapsedSeconds(clock: TurnClock, now: number): number {
  const end = clock.submittedAt ?? now;
  return Math.max(0, (end - clock.turnStartedAt) / 1000);
}

/** Turn_Timer: 60 seconds counting down to 0 (Req 11.6). */
export function turnTimeLeft(clock: TurnClock, now: number): number {
  return Math.max(0, TURN_SECONDS - elapsedSeconds(clock, now));
}

/** Seconds drawn from the Time_Bank this turn: only time beyond the Turn_Timer (Req 18.3, 18.4, 18.5). */
export function bankConsumed(clock: TurnClock, now: number): number {
  return Math.max(0, elapsedSeconds(clock, now) - TURN_SECONDS);
}

/** Bank left after this turn's consumption, never below 0 (Req 18.3). */
export function bankRemaining(bankAtTurnStart: number, clock: TurnClock, now: number): number {
  return Math.max(0, bankAtTurnStart - bankConsumed(clock, now));
}

/** Formats whole seconds as m:ss (Req 18.6). Fractions are rounded up so 0:00 means empty. */
export function formatBank(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Parses m:ss back to seconds. Returns null for malformed input. */
export function parseBank(text: string): number | null {
  const match = /^(\d+):([0-5]\d)$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
