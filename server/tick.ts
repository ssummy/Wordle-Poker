import { conditionMet } from '../shared/moves';
import { bankRemaining, turnTimeLeft } from '../shared/timebank';
import type { Player, Result, Room } from '../shared/types';
import { advanceTurn, autoSubmit, isSkipped, nextActiveIndex, submitGuess, visibleBoard } from './engine';
import type { EngineContext, EngineError } from './engine';

/** Req 18.10, 18.11. Marks the Player eliminated, loses the Board, and clears queues. */
function eliminate(room: Room, player: Player): void {
  player.status = 'eliminated';
  player.boardState = 'lost';
  player.bankSeconds = 0;
  player.preMove = null;
  player.conditionalMoves = [];
  player.flipAvailable = false;
  player.flipTargetId = null;
  // A Flip_Reveal held by someone else that targets this Player stays usable on their First_Guess.
  void room;
}

/** Req 11.7. Submits a queued move for the Active_Player when the Turn_Timer is at zero. */
function submitQueuedAtExpiry(room: Room, active: Player, now: number, ctx: EngineContext): void {
  if (active.preMove === null && active.conditionalMoves.length === 0) return;
  let word: string;
  if (active.preMove !== null) {
    word = active.preMove;
    active.preMove = null;
  } else {
    const n = room.players.length;
    const preceding = room.players[(room.activeIndex - 1 + n) % n];
    const view = visibleBoard(preceding);
    const met = active.conditionalMoves.findIndex((m) => conditionMet(m.requirements, view));
    const [move] = active.conditionalMoves.splice(met === -1 ? 0 : met, 1);
    word = move.guess;
  }
  // An invalid queued word leaves the turn open for a manual Guess.
  submitGuess(room, active, word, now, ctx);
}

function runTick(room: Room, now: number, ctx: EngineContext): void {
  const active = room.players[room.activeIndex];
  if (!active || active.status !== 'active' || active.boardState !== 'playing') {
    advanceTurn(room, now, ctx);
    return;
  }
  const clock = { turnStartedAt: room.turnStartedAt, submittedAt: null };

  // Time_Bank drains by timestamp, whether or not the Player is connected (Req 18.3, 18.9).
  if (bankRemaining(active.bankSeconds, clock, now) <= 0) {
    eliminate(room, active);
    advanceTurn(room, now, ctx);
    return;
  }

  // Skip a Player disconnected over 120 s without eliminating them (Req 16.3).
  if (isSkipped(active, now)) {
    const next = nextActiveIndex(room, room.activeIndex, now, true);
    if (next !== -1) {
      active.bankSeconds = bankRemaining(active.bankSeconds, clock, now);
      room.activeIndex = next;
      room.turnStartedAt = now;
      autoSubmit(room, active, now, ctx);
      return;
    }
  }

  if (turnTimeLeft(clock, now) <= 0) submitQueuedAtExpiry(room, active, now, ctx);
}

/**
 * Advances time-based state of a Room (Req 18.19). Works on a copy and returns it; a Room
 * outside a Round is returned unchanged. Never throws.
 */
export function tick(room: Room, now: number, ctx: EngineContext): Room {
  if (room.phase !== 'inRound') return room;
  try {
    const copy = structuredClone(room);
    runTick(copy, now, ctx);
    return copy;
  } catch {
    return room;
  }
}

/** Req 16.2. Marks a Player disconnected. Their bank keeps draining by timestamp if they are active. */
export function markDisconnected(room: Room, playerId: string, now: number): Result<Room, EngineError> {
  const copy = structuredClone(room);
  const p = copy.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, error: { code: 'no_such_player', message: 'Player not found' } };
  if (p.connected) {
    p.connected = false;
    p.disconnectedAt = now;
  }
  return { ok: true, value: copy };
}

/**
 * Req 16.2, 16.3. Restores a reconnecting Player. Seat, Board, queues, and bank are untouched,
 * because the bank is derived from timestamps; the Player re-enters the turn order.
 */
export function markReconnected(room: Room, playerId: string, now: number): Result<Room, EngineError> {
  const copy = structuredClone(room);
  const p = copy.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, error: { code: 'no_such_player', message: 'Player not found' } };
  p.connected = true;
  p.disconnectedAt = null;
  copy.lastConnectedAt = now;
  return { ok: true, value: copy };
}
