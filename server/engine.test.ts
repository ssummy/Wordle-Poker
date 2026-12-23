import { describe, expect, it } from 'vitest';
import { applyAction } from './engine';
import type { EngineContext } from './engine';
import { RoomManager } from './rooms';
import type { Action, Room } from '../shared/types';

const dictionary = ['crane', 'slate', 'raise', 'stare', 'adieu', 'mound', 'pious'];
const ctx: EngineContext = { dictionary, rng: () => 0 };

function setup(n = 3): Room {
  const mgr = new RoomManager();
  const room = mgr.createRoom(true);
  for (let i = 0; i < n; i++) mgr.join(room.id, `p${i}`);
  const r = applyAction(room, room.hostId, { type: 'start' }, 1000, ctx);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

function act(room: Room, id: string, a: Action, now = 2000): Room {
  const r = applyAction(room, id, a, now, ctx);
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
}

function code(room: Room, id: string, a: Action): string | null {
  const r = applyAction(room, id, a, 2000, ctx);
  return r.ok ? null : r.error.code;
}

describe('Pre_Move', () => {
  it('queues only for non-active, active-status Players with dictionary words', () => {
    const room = setup();
    const [a, b] = room.players;
    expect(code(room, a.id, { type: 'queuePreMove', word: 'crane' })).toBe('is_active');
    expect(code(room, b.id, { type: 'queuePreMove', word: 'zzzzz' })).toBe('not_in_word_list');
    room.players[1].status = 'eliminated';
    expect(code(room, b.id, { type: 'queuePreMove', word: 'crane' })).toBe('eliminated');
  });

  it('cancel clears, and it is submitted at turn start then removed', () => {
    let room = setup();
    const [a, b] = room.players;
    room = act(room, b.id, { type: 'queuePreMove', word: 'raise' });
    expect(room.players[1].preMove).toBe('raise');
    room = act(room, b.id, { type: 'cancelPreMove' });
    expect(room.players[1].preMove).toBeNull();
    room = act(room, b.id, { type: 'queuePreMove', word: 'raise' });
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    expect(room.players[1].guesses.map((g) => g.word)).toEqual(['raise']);
    expect(room.players[1].preMove).toBeNull();
    expect(room.players[room.activeIndex].id).toBe(room.players[2].id);
  });
});

describe('Conditional_Move', () => {
  it('uses the first matching move by priority, then falls back to Pre_Move', () => {
    let room = setup();
    const [a, b] = room.players;
    const none = { id: 'm0', guess: 'adieu', requirements: [{ position: 0, color: 'yellow' as const }] };
    const hit = { id: 'm1', guess: 'stare', requirements: [{ position: 0, letter: 'c' }] };
    const hit2 = { id: 'm2', guess: 'pious', requirements: [] };
    expect(code(room, b.id, { type: 'addConditionalMove', move: { ...hit, guess: 'zzzzz' } })).toBe('not_in_word_list');
    for (const move of [none, hit, hit2]) room = act(room, b.id, { type: 'addConditionalMove', move });
    room = act(room, b.id, { type: 'queuePreMove', word: 'mound' });
    // 'c' is not revealed by default letters, so m1 is unmet; m2 (no requirements) wins over the Pre_Move.
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    expect(room.players[1].guesses.map((g) => g.word)).toEqual(['pious']);
    expect(room.players[1].conditionalMoves.map((m) => m.id)).toEqual(['m0', 'm1']);
  });

  it('cancel removes by id', () => {
    let room = setup();
    const b = room.players[1];
    room = act(room, b.id, { type: 'addConditionalMove', move: { id: 'x', guess: 'crane', requirements: [] } });
    room = act(room, b.id, { type: 'cancelConditionalMove', id: 'x' });
    expect(room.players[1].conditionalMoves).toEqual([]);
    expect(code(room, b.id, { type: 'cancelConditionalMove', id: 'x' })).toBe('no_such_move');
  });
});

/** A Room already in Round 2 with the given Penalty Card letter. */
function inRound2(n = 3, penalty = 'e'): Room {
  const room = setup(n);
  room.round = 2;
  room.penaltyLetter = penalty;
  return room;
}

describe('Flip_Reveal and the Penalty Card', () => {
  it('grants no flip in Round 1, even when the First_Guess contains E', () => {
    let room = setup();
    room = act(room, room.players[0].id, { type: 'guess', word: 'crane' });
    expect(room.players[1].flipAvailable).toBe(false);
  });

  it('is granted when the First_Guess has the Penalty Card letter, consumed on use, and rejected afterwards', () => {
    let room = inRound2();
    const [a, b] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    expect(room.players[1].flipAvailable).toBe(true);
    expect(room.players[1].flipTargetId).toBe(a.id);
    // 'r' and 'e' and 'n' are face up; position 0 is 'c'.
    expect(code(room, b.id, { type: 'flipReveal', position: 1 })).toBe('already_revealed');
    room = act(room, b.id, { type: 'flipReveal', position: 0 });
    expect(room.players[0].flippedTiles).toEqual([0]);
    expect(room.players[0].revealed).not.toContain('c'); // only that tile turns over, not every 'c'
    expect(room.players[1].flipAvailable).toBe(false);
    expect(code(room, b.id, { type: 'flipReveal', position: 0 })).toBe('no_flip');
  });

  it('is not granted when the First_Guess lacks the Penalty Card letter', () => {
    let room = inRound2(3, 'z');
    room = act(room, room.players[0].id, { type: 'guess', word: 'crane' });
    expect(room.players[1].flipAvailable).toBe(false);
  });

  it('is discarded when the holder guesses without using it', () => {
    let room = inRound2();
    const [a, b] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    room = act(room, b.id, { type: 'guess', word: 'slate' });
    expect(room.players[1].flipAvailable).toBe(false);
    expect(code(room, b.id, { type: 'flipReveal', position: 0 })).toBe('no_flip');
  });

  it('reveals only the letters of the Player\'s own previous First_Guess after Round 1', () => {
    let room = setup(2);
    const [a, b] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'pious' });
    room = act(room, b.id, { type: 'guess', word: 'mound' });
    for (let i = 0; i < 5; i++) {
      room = act(room, a.id, { type: 'guess', word: 'pious' });
      room = act(room, b.id, { type: 'guess', word: 'mound' });
    }
    expect(room.phase).toBe('roundEnd');
    room = act(room, room.hostId, { type: 'nextRound' });
    expect(new Set(room.players[0].revealed)).toEqual(new Set(['p', 'i', 'o', 'u', 's']));
    expect(room.penaltyLetter).toBe('e'); // nobody was second place, so the default applies
  });
});

describe('Round end and the second-place Penalty Card choice', () => {
  it('deals the same Secret_Word to every Player each Round', () => {
    const room = setup(3);
    expect(new Set(room.players.map((p) => p.secretWord)).size).toBe(1);
    const seq = [0.2, 0.9, 0.5];
    let i = 0;
    room.phase = 'roundEnd';
    const r = applyAction(room, room.hostId, { type: 'nextRound' }, 3000, { ...ctx, rng: () => seq[i++ % 3] });
    if (!r.ok) throw new Error(r.error.message);
    expect(new Set(r.value.players.map((p) => p.secretWord)).size).toBe(1);
  });

  it('ends the Round when the second Player solves the word, and only they may choose the next letter', () => {
    let room = setup(3);
    const [a, b, c] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'crane' }); // secret is 'crane' with rng 0
    expect(room.phase).toBe('inRound');
    room = act(room, b.id, { type: 'guess', word: 'crane' });
    expect(room.phase).toBe('roundEnd');
    expect(room.winOrder).toEqual([a.id, b.id]);
    expect(code(room, a.id, { type: 'choosePenalty', letter: 's' })).toBe('not_second_place');
    expect(code(room, c.id, { type: 'choosePenalty', letter: 's' })).toBe('not_second_place');
    expect(code(room, b.id, { type: 'choosePenalty', letter: '1' })).toBe('bad_letter');
    room = act(room, b.id, { type: 'choosePenalty', letter: 'S' });
    expect(room.nextPenaltyLetter).toBe('s');
    room = act(room, room.hostId, { type: 'nextRound' });
    expect(room.round).toBe(2);
    expect(room.penaltyLetter).toBe('s');
    expect(room.nextPenaltyLetter).toBeNull();
    expect(room.winOrder).toEqual([]);
  });

  it('awards a round win to the first Player to solve the word, and keeps counting', () => {
    let room = setup(2);
    const [a, b] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    room = act(room, b.id, { type: 'guess', word: 'crane' });
    expect(room.phase).toBe('roundEnd');
    expect(room.players[0].roundsWon).toBe(1);
    expect(room.players[1].roundsWon).toBe(0);
    room = act(room, room.hostId, { type: 'nextRound' });
    const secret = room.players[0].secretWord;
    room = act(room, a.id, { type: 'guess', word: secret });
    room = act(room, b.id, { type: 'guess', word: secret });
    expect(room.players[0].roundsWon).toBe(2);
  });
  it('tracks stats, and only the Host can end the game, after which each Player gets a result', () => {
    let room = setup(2);
    const [a, b] = room.players;
    room = act(room, a.id, { type: 'guess', word: 'slate' });
    room = act(room, b.id, { type: 'guess', word: 'slate' });
    room = act(room, a.id, { type: 'guess', word: 'crane' });
    room = act(room, b.id, { type: 'guess', word: 'crane' });
    expect(room.phase).toBe('roundEnd');
    const s = room.players[0].stats;
    expect(s.guesses).toBe(2);
    expect(s.wordsEliminated).toBe(6); // 7 words, then only 'crane' fits slate's colors
    expect(s.wins).toBe(1);
    expect(s.remainingAtWinTotal).toBe(1);
    expect(s.rounds).toBe(1);
    expect(s.green + s.yellow + s.grey).toBe(10);
    expect(code(room, b.id, { type: 'endGame' })).toBe('not_host');
    room = act(room, room.hostId, { type: 'endGame' });
    expect(room.phase).toBe('ended');
    expect(code(room, room.hostId, { type: 'nextRound' })).toBe('round_not_over');
  });
  it('uses E when the second-place Player does not choose', () => {
    let room = setup(2);
    room = act(room, room.players[0].id, { type: 'guess', word: 'crane' });
    room = act(room, room.players[1].id, { type: 'guess', word: 'crane' });
    room = act(room, room.hostId, { type: 'nextRound' });
    expect(room.penaltyLetter).toBe('e');
  });
});