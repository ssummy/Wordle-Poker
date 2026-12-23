import { addGuess, pickSecret } from '../shared/board';
import type { Rng } from '../shared/board';
import { maskBoard } from '../shared/mask';
import { candidates } from '../shared/filter';
import { conditionMet } from '../shared/moves';
import { DEFAULT_REVEALED, nextRevealed } from '../shared/reveal';
import { bankRemaining } from '../shared/timebank';
import type { Action, ConditionalMove, MaskedTile, Pattern, Player, Result, Room } from '../shared/types';
import { validateGuess } from '../shared/validate';
import { INITIAL_BANK_SECONDS, SKIP_AFTER_MS } from './rooms';

export type EngineError = { code: string; message: string };

/** Injected dependencies so the reducer is deterministic. */
export interface EngineContext {
  /** Answer list: secrets are dealt from here. */
  dictionary: readonly string[] | ReadonlySet<string>;
  /** Words accepted as guesses. Defaults to dictionary. */
  allowed?: readonly string[] | ReadonlySet<string>;
  rng?: Rng;
}

function fail<T>(code: string, message: string): Result<T, EngineError> {
  return { ok: false, error: { code, message } };
}

/** A Player who takes part in the current Round's turn order (Req 11.10, 18.12). */
function inPlay(p: Player): boolean {
  return p.status === 'active';
}

/** Round-end test (Req 11.5, 18.18). True when no in-play Player still has an open Board. */
export function isRoundOver(room: Room): boolean {
  return !room.players.some((p) => inPlay(p) && p.boardState === 'playing');
}

/** True when the Player has been disconnected for more than 120 s (Req 16.3). */
export function isSkipped(p: Player, now: number): boolean {
  return !p.connected && p.disconnectedAt !== null && now - p.disconnectedAt > SKIP_AFTER_MS;
}

/**
 * Index of the next Player after `from` in Seat order who is in play and still playing, or -1.
 * With `now`, Players disconnected over 120 s are skipped when `strict` is set.
 */
export function nextActiveIndex(room: Room, from: number, now?: number, strict = false): number {
  const n = room.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    const p = room.players[i];
    if (!inPlay(p) || p.boardState !== 'playing') continue;
    if (strict && now !== undefined && isSkipped(p, now)) continue;
    return i;
  }
  return -1;
}

function dictionaryArray(dict: EngineContext['dictionary']): string[] {
  return Array.isArray(dict) ? (dict as string[]) : [...(dict as ReadonlySet<string>)];
}

function dealSecret(ctx: EngineContext): string {
  return pickSecret(dictionaryArray(ctx.dictionary), ctx.rng ?? Math.random);
}

function resetForRound(p: Player, secret: string): void {
  // Revealed_Letters come only from this Player's own First_Guess last Round (Req 13.2-13.4, 13.9).
  const { revealed, flipGranted } = nextRevealed(p.firstGuessLastRound);
  p.firstGuessLastRound = null; // set again by this Round's First_Guess; stays null if none (Req 13.3)
  p.flipEligible = flipGranted;
  p.secretWord = secret;
  p.guesses = [];
  p.boardState = 'playing';
  p.revealed = [...revealed];
  p.flipAvailable = false;
  p.flipTargetId = null;
  p.flippedTiles = [];
  p.preMove = null;
  p.conditionalMoves = [];
}

function doStart(room: Room, playerId: string, now: number, ctx: EngineContext): Result<Room, EngineError> {
  if (room.phase !== 'lobby') return fail('already_started', 'The game has already started');
  if (room.hostId !== playerId) return fail('not_host', 'Only the Host can start the game');
  if (room.players.length < 2) return fail('not_enough_players', 'At least 2 Players are required');
  if (dictionaryArray(ctx.dictionary).length === 0) return fail('no_dictionary', 'Dictionary is empty');

  // Everyone chases the same Secret_Word within a Round.
  const secret = dealSecret(ctx);
  room.players.forEach((p, i) => {
    p.seat = i;
    p.status = 'active';
    resetForRound(p, secret);
    // Round 1 uses the default Revealed_Letters (Req 13.1).
    p.revealed = [...DEFAULT_REVEALED];
    p.flipEligible = true;
  });
  room.round = 1;
  room.penaltyLetter = null; // no flips in Round 1
  room.nextPenaltyLetter = null;
  room.winOrder = [];
  room.phase = 'inRound';
  room.activeIndex = 0;
  room.turnStartedAt = now;
  return { ok: true, value: room };
}

function doGuess(
  room: Room,
  playerId: string,
  word: unknown,
  now: number,
  ctx: EngineContext,
): Result<Room, EngineError> {
  if (room.phase !== 'inRound') return fail('not_in_round', 'No Round is in progress');
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  if (player.status !== 'active') return fail('eliminated', 'Eliminated Players cannot guess');
  if (room.players[room.activeIndex]?.id !== playerId) return fail('not_your_turn', 'It is not your turn');
  if (typeof word !== 'string') return fail('bad_word', 'Guess must be a string');

  return submitGuess(room, player, word, now, ctx);
}

/** How many answers are still possible given only these guesses. */
function remainingCount(ctx: EngineContext, guesses: readonly { word: string; pattern: Pattern }[]): number {
  return candidates(dictionaryArray(ctx.dictionary), {
    guesses: guesses.map((g) => ({ word: g.word, pattern: g.pattern })),
    eliminated: new Set<string>(),
    known: [null, null, null, null, null],
    presentNotAt: [],
  }).length;
}

/** Ends the Round. The first Player to solve the word, if any, wins it. */
function endRound(room: Room): void {
  room.phase = 'roundEnd';
  // Fold this Round's boards into each participant's running stats.
  for (const p of room.players) {
    if (p.status !== 'active' && p.guesses.length === 0) continue;
    p.stats.rounds += 1;
    for (const g of p.guesses) {
      g.pattern.forEach((color, i) => {
        p.stats[color] += 1;
        if (p.revealed.includes(g.word[i])) p.stats.faceUpTiles += 1;
      });
    }
  }
  const winner = room.players.find((p) => p.id === room.winOrder[0]);
  if (winner) winner.roundsWon += 1;
}

/** Applies a Guess for the Active_Player and advances the turn. */
export function submitGuess(
  room: Room,
  player: Player,
  word: string,
  now: number,
  ctx: EngineContext,
): Result<Room, EngineError> {
  const result = addGuess({ secret: player.secretWord, guesses: player.guesses, state: player.boardState }, word, ctx.allowed ?? ctx.dictionary);
  if (!result.ok) return result;

  const board = result.value;
  // Stats: how many answers this guess ruled out, and how many were left when it won.
  const before = remainingCount(ctx, player.guesses);
  const after = remainingCount(ctx, board.guesses);
  player.stats.guesses += 1;
  player.stats.wordsEliminated += Math.max(0, before - after);
  if (board.state === 'won') {
    player.stats.wins += 1;
    player.stats.remainingAtWinTotal += before;
  }
  const isFirstGuess = player.guesses.length === 0;
  if (isFirstGuess) player.firstGuessLastRound = word;
  player.guesses = board.guesses;
  player.boardState = board.state;
  // Submitting stops the draw-down; consumed time is never refunded (Req 18.5).
  player.bankSeconds = bankRemaining(player.bankSeconds, { turnStartedAt: room.turnStartedAt, submittedAt: null }, now);
  // An unused Flip_Reveal is discarded when its holder guesses (Req 13.7).
  player.flipAvailable = false;
  player.flipTargetId = null;
  player.preMove = null;

  // From Round 2 on, playing the Penalty Card letter in a First_Guess lets the next Player flip one of
  // this Player's hidden tiles. There are no flips in Round 1.
  if (isFirstGuess && room.round > 1 && room.penaltyLetter !== null && word.includes(room.penaltyLetter)) {
    const holder = nextActiveIndex(room, room.activeIndex);
    if (holder !== -1 && room.players[holder].id !== player.id) {
      room.players[holder].flipAvailable = true;
      room.players[holder].flipTargetId = player.id;
    }
  }

  // The Round ends when the second Player solves the word. That Player picks the next Penalty Card.
  if (board.state === 'won') room.winOrder.push(player.id);
  if (room.winOrder.length >= 2) {
    endRound(room);
    return { ok: true, value: room };
  }
  advanceTurn(room, now, ctx);
  return { ok: true, value: room };
}

/** Moves to the next playable Player, or ends the Round (Req 11.3, 11.5, 18.12, 18.18). */
export function advanceTurn(room: Room, now: number, ctx: EngineContext): void {
  const preceding = room.players[room.activeIndex];
  // Prefer Players who are not skipped (Req 16.3); fall back to any Player still playing.
  let next = nextActiveIndex(room, room.activeIndex, now, true);
  if (next === -1) next = nextActiveIndex(room, room.activeIndex);
  if (next === -1) {
    endRound(room);
    return;
  }
  room.activeIndex = next;
  room.turnStartedAt = now;
  autoSubmit(room, preceding, now, ctx);
}

/** The preceding Player's Board as the next Player sees it (colors plus revealed letters). */
export function visibleBoard(preceding: Player): MaskedTile[][] {
  const revealed = new Set(preceding.revealed);
  return maskBoard(preceding.guesses, revealed, preceding.flippedTiles);
}

/**
 * At turn start, submits the first matching Conditional_Move, otherwise the Pre_Move
 * (Req 14.3, 15.6, 15.8). Runs immediately, so well within 1 second. Used entries leave the queue.
 */
export function autoSubmit(room: Room, preceding: Player, now: number, ctx: EngineContext): void {
  const player = room.players[room.activeIndex];
  if (!player || player.id === preceding.id) return;
  const view = visibleBoard(preceding);
  let word: string | null = null;
  const idx = player.conditionalMoves.findIndex((m) => conditionMet(m.requirements, view));
  if (idx !== -1) {
    word = player.conditionalMoves[idx].guess;
    player.conditionalMoves.splice(idx, 1);
  } else if (player.preMove !== null) {
    word = player.preMove;
    player.preMove = null;
  }
  // Queued words were dictionary-checked on entry; if a guess still fails, the Player plays manually.
  if (word !== null) submitGuess(room, player, word, now, ctx);
}

function queueChecks(room: Room, playerId: string): Result<Player, EngineError> {
  if (room.phase !== 'inRound') return fail('not_in_round', 'No Round is in progress');
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  if (player.status !== 'active') return fail('eliminated', 'Eliminated Players cannot queue moves');
  if (room.players[room.activeIndex]?.id === playerId) {
    return fail('is_active', 'Moves can only be queued while it is not your turn');
  }
  return { ok: true, value: player };
}

function doQueuePreMove(room: Room, playerId: string, word: unknown, ctx: EngineContext): Result<Room, EngineError> {
  const checked = queueChecks(room, playerId);
  if (!checked.ok) return checked;
  if (typeof word !== 'string') return fail('bad_word', 'Pre_Move must be a string');
  const valid = validateGuess(word, ctx.allowed ?? ctx.dictionary);
  if (!valid.ok) return valid;
  checked.value.preMove = word;
  return { ok: true, value: room };
}

function doCancelPreMove(room: Room, playerId: string): Result<Room, EngineError> {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  player.preMove = null;
  return { ok: true, value: room };
}

function validMoveShape(m: unknown): m is ConditionalMove {
  if (!m || typeof m !== 'object') return false;
  const mv = m as Partial<ConditionalMove>;
  if (typeof mv.id !== 'string' || mv.id === '' || typeof mv.guess !== 'string') return false;
  if (!Array.isArray(mv.requirements)) return false;
  return mv.requirements.every(
    (r) =>
      r &&
      typeof r === 'object' &&
      Number.isInteger(r.position) &&
      r.position >= 0 &&
      r.position <= 4 &&
      (r.letter === undefined || (typeof r.letter === 'string' && /^[a-z]$/.test(r.letter))) &&
      (r.color === undefined || r.color === 'green' || r.color === 'yellow' || r.color === 'grey'),
  );
}

function doAddConditionalMove(room: Room, playerId: string, move: unknown, ctx: EngineContext): Result<Room, EngineError> {
  const checked = queueChecks(room, playerId);
  if (!checked.ok) return checked;
  if (!validMoveShape(move)) return fail('bad_move', 'Invalid Conditional_Move');
  const valid = validateGuess(move.guess, ctx.allowed ?? ctx.dictionary);
  if (!valid.ok) return valid;
  const player = checked.value;
  if (player.conditionalMoves.some((m) => m.id === move.id)) return fail('duplicate_move', 'Move id already used');
  player.conditionalMoves.push({
    id: move.id,
    guess: move.guess,
    requirements: move.requirements.map((r) => ({ ...r })),
  });
  return { ok: true, value: room };
}

function doCancelConditionalMove(room: Room, playerId: string, id: unknown): Result<Room, EngineError> {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  const i = player.conditionalMoves.findIndex((m) => m.id === id);
  if (i === -1) return fail('no_such_move', 'No such Conditional_Move');
  player.conditionalMoves.splice(i, 1);
  return { ok: true, value: room };
}

/** Req 13.6, 13.8. Reveals one unrevealed tile of the preceding Player's First_Guess. */
function doFlipReveal(room: Room, playerId: string, position: unknown): Result<Room, EngineError> {
  if (room.phase !== 'inRound') return fail('not_in_round', 'No Round is in progress');
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  if (!player.flipAvailable || player.flipTargetId === null) return fail('no_flip', 'No Flip_Reveal available');
  const target = room.players.find((p) => p.id === player.flipTargetId);
  const first = target?.guesses[0];
  if (!target || !first) return fail('no_flip', 'No Flip_Reveal available');
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > 4) {
    return fail('bad_position', 'Position must be 0 to 4');
  }
  const letter = first.word[position];
  // Only the chosen tile turns face up. Another copy of the same letter stays hidden.
  if (target.revealed.includes(letter) || target.flippedTiles.includes(position)) {
    return fail('already_revealed', 'That tile is already revealed');
  }
  target.flippedTiles.push(position);
  player.flipAvailable = false;
  player.flipTargetId = null;
  return { ok: true, value: room };
}

/** The second Player to solve the word picks the Penalty Card letter for the next Round. */
function doChoosePenalty(room: Room, playerId: string, letter: unknown): Result<Room, EngineError> {
  if (room.phase !== 'roundEnd') return fail('round_not_over', 'The Round has not ended');
  if (room.winOrder[1] !== playerId) return fail('not_second_place', 'Only the second-place Player chooses the Penalty Card');
  if (typeof letter !== 'string' || !/^[a-zA-Z]$/.test(letter)) return fail('bad_letter', 'Choose a single letter');
  room.nextPenaltyLetter = letter.toLowerCase();
  return { ok: true, value: room };
}

/** The Host ends the game after a Round instead of starting another. */
function doEndGame(room: Room, playerId: string): Result<Room, EngineError> {
  if (room.phase !== 'roundEnd') return fail('round_not_over', 'The Round has not ended');
  if (room.hostId !== playerId) return fail('not_host', 'Only the Host can end the game');
  room.phase = 'ended';
  return { ok: true, value: room };
}

/** Req 18.15, 18.17. An Eliminated_Player waits to return at the next Round. */
function doRejoin(room: Room, playerId: string): Result<Room, EngineError> {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return fail('no_such_player', 'Player not found');
  if (player.status !== 'eliminated') return fail('not_eliminated', 'Only eliminated Players can rejoin');
  player.status = 'waitingRejoin';
  return { ok: true, value: room };
}

function doNextRound(room: Room, playerId: string, now: number, ctx: EngineContext): Result<Room, EngineError> {
  if (room.phase !== 'roundEnd') return fail('round_not_over', 'The Round has not ended');
  if (room.hostId !== playerId) return fail('not_host', 'Only the Host can start the next Round');

  for (const p of room.players) {
    if (p.status === 'waitingRejoin') {
      // Rejoining Players return at their original Seat with a fresh bank (Req 18.16).
      p.status = 'active';
      p.bankSeconds = INITIAL_BANK_SECONDS;
    }
  }
  const first = room.players.findIndex(inPlay);
  if (first === -1) return fail('no_players', 'No Players are available for the next Round');

  const secret = dealSecret(ctx); // one shared Secret_Word for this Round
  for (const p of room.players) {
    if (inPlay(p)) resetForRound(p, secret);
    else {
      // Eliminated Players are excluded from this Round's turn order (Req 11.10).
      p.guesses = [];
      p.firstGuessLastRound = null;
      p.preMove = null;
      p.conditionalMoves = [];
      p.flipAvailable = false;
      p.flipTargetId = null;
      p.flippedTiles = [];
    }
  }
  room.round += 1;
  room.penaltyLetter = room.nextPenaltyLetter ?? 'e';
  room.nextPenaltyLetter = null;
  room.winOrder = [];
  room.phase = 'inRound';
  room.activeIndex = first;
  room.turnStartedAt = now;
  return { ok: true, value: room };
}

/**
 * Game engine reducer (Req 16.6). Pure: works on a copy of `room` and returns it, so a
 * rejected action leaves the input untouched. Never throws. Fixed settings (Req 9.4)
 * are never modified by any action.
 */
export function applyAction(
  room: Room,
  playerId: string,
  action: Action,
  now: number,
  ctx: EngineContext,
): Result<Room, EngineError> {
  try {
    if (!action || typeof action !== 'object') return fail('bad_action', 'Invalid action');
    const copy = structuredClone(room);
    switch (action.type) {
      case 'start':
        return doStart(copy, playerId, now, ctx);
      case 'guess':
        return doGuess(copy, playerId, action.word, now, ctx);
      case 'nextRound':
        return doNextRound(copy, playerId, now, ctx);
      case 'queuePreMove':
        return doQueuePreMove(copy, playerId, action.word, ctx);
      case 'cancelPreMove':
        return doCancelPreMove(copy, playerId);
      case 'addConditionalMove':
        return doAddConditionalMove(copy, playerId, action.move, ctx);
      case 'cancelConditionalMove':
        return doCancelConditionalMove(copy, playerId, action.id);
      case 'flipReveal':
        return doFlipReveal(copy, playerId, action.position);
      case 'rejoin':
        return doRejoin(copy, playerId);
      case 'endGame':
        return doEndGame(copy, playerId);
      case 'choosePenalty':
        return doChoosePenalty(copy, playerId, action.letter);
      case 'join':
        return fail('use_room_manager', 'Joining is handled by the Room manager');
      default:
        return fail('unsupported', 'Action is not supported yet');
    }
  } catch {
    return fail('internal_error', 'Could not apply action');
  }
}
