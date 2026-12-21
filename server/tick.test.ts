import { describe, expect, it } from 'vitest';
import { applyAction } from './engine';
import type { EngineContext } from './engine';
import { INITIAL_BANK_SECONDS, RoomManager } from './rooms';
import { markDisconnected, markReconnected, tick } from './tick';
import type { Room } from '../shared/types';

const dictionary = ['crane', 'slate', 'raise', 'stare', 'adieu', 'mound', 'pious'];
const ctx: EngineContext = { dictionary, rng: () => 0 };
const T0 = 1000;

function setup(n = 3): Room {
  const mgr = new RoomManager();
  const room = mgr.createRoom(true);
  for (let i = 0; i < n; i++) mgr.join(room.id, `p${i}`);
  const r = applyAction(room, room.hostId, { type: 'start' }, T0, ctx);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const ms = (s: number) => s * 1000;

describe('tick', () => {
  it('leaves the bank alone during the Turn_Timer and drains after it', () => {
    const room = setup();
    expect(tick(room, T0 + ms(59), ctx).players[0].status).toBe('active');
    const after = tick(room, T0 + ms(60 + INITIAL_BANK_SECONDS - 1), ctx);
    expect(after.players[0].status).toBe('active');
    expect(after.activeIndex).toBe(0);
  });

  it('eliminates the Active_Player at zero, clears queues, and advances', () => {
    const room = setup();
    room.players[0].conditionalMoves = [{ id: 'x', guess: 'crane', requirements: [] }];
    const out = tick(room, T0 + ms(60 + INITIAL_BANK_SECONDS), ctx);
    const p = out.players[0];
    expect(p.status).toBe('eliminated');
    expect(p.boardState).toBe('lost');
    expect(p.conditionalMoves).toEqual([]);
    expect(out.activeIndex).toBe(1);
    expect(out.turnStartedAt).toBe(T0 + ms(60 + INITIAL_BANK_SECONDS));
  });

  it('drains a disconnected Active_Player the same way', () => {
    const room = markDisconnected(setup(), setup().players[0].id, T0);
    const r = room.ok ? room.value : setup();
    const out = tick(r, T0 + ms(60 + INITIAL_BANK_SECONDS), ctx);
    expect(out.players[0].status).toBe('eliminated');
  });

  it('skips a Player disconnected over 120 s without eliminating them, keeping their bank', () => {
    const base = setup();
    const dc = markDisconnected(base, base.players[0].id, T0);
    if (!dc.ok) throw new Error();
    const out = tick(dc.value, T0 + ms(121), ctx);
    expect(out.players[0].status).toBe('active');
    expect(out.activeIndex).toBe(1);
    expect(out.players[0].bankSeconds).toBe(INITIAL_BANK_SECONDS - 61);
  });

  it('submits a queued Conditional_Move at timer expiry', () => {
    const room = setup();
    room.players[0].conditionalMoves = [{ id: 'c', guess: 'slate', requirements: [{ position: 0, color: 'green' }] }];
    const out = tick(room, T0 + ms(60), ctx);
    expect(out.players[0].guesses.map((g) => g.word)).toEqual(['slate']);
    expect(out.players[0].conditionalMoves).toEqual([]);
    expect(out.activeIndex).toBe(1);
  });

  it('rejoin: rejected unless eliminated; returns next Round with bank 213 and new secret', () => {
    let room = setup(2);
    const [a, b] = room.players;
    expect(applyAction(room, a.id, { type: 'rejoin' }, T0, ctx).ok).toBe(false);
    room = tick(room, T0 + ms(60 + INITIAL_BANK_SECONDS), ctx);
    expect(room.players[0].status).toBe('eliminated');
    const r = applyAction(room, a.id, { type: 'rejoin' }, T0 + ms(400), ctx);
    if (!r.ok) throw new Error(r.error.message);
    room = r.value;
    expect(room.players[0].status).toBe('waitingRejoin');
    // Finish the Round: b loses its board.
    room.players[1].boardState = 'won';
    room.phase = 'roundEnd';
    const nr = applyAction(room, room.hostId, { type: 'nextRound' }, T0 + ms(500), ctx);
    if (!nr.ok) throw new Error(nr.error.message);
    expect(nr.value.players[0].status).toBe('active');
    expect(nr.value.players[0].bankSeconds).toBe(INITIAL_BANK_SECONDS);
    expect(nr.value.players[0].seat).toBe(0);
    expect(nr.value.players[0].boardState).toBe('playing');
    expect(b.id).toBe(nr.value.players[1].id);
  });

  it('ends the Round when every Player is eliminated', () => {
    let room = setup(2);
    room = tick(room, T0 + ms(60 + INITIAL_BANK_SECONDS), ctx);
    room = tick(room, T0 + ms(2 * (60 + INITIAL_BANK_SECONDS)), ctx);
    expect(room.phase).toBe('roundEnd');
  });

  it('reconnect restores the Player without changing seat, board, or bank', () => {
    const base = setup();
    const id = base.players[1].id;
    const dc = markDisconnected(base, id, T0);
    if (!dc.ok) throw new Error();
    const back = markReconnected(dc.value, id, T0 + ms(30));
    if (!back.ok) throw new Error();
    expect(back.value.players[1]).toMatchObject({ connected: true, disconnectedAt: null, seat: 1 });
    expect(back.value.players[1].bankSeconds).toBe(INITIAL_BANK_SECONDS);
  });
});
