import { describe, expect, it } from 'vitest';
import type { RoomView } from '@wordle/shared';
import { shareUnchanged } from './net';

const player = (id: string, bank: number) => ({
  id,
  name: id,
  seat: 0,
  connected: true,
  status: 'active' as const,
  bankSeconds: bank,
  board: [],
  boardState: 'playing' as const,
  roundsWon: 0,
  revealed: ['r'],
});

const view = (turn: number, bankB: number): RoomView =>
  ({
    roomId: 'r',
    phase: 'inRound',
    round: 1,
    penaltyLetter: null,
    nextPenaltyLetter: null,
    winOrder: [],
    settings: { hudEnabled: true, maxPlayers: 8 },
    hostId: 'a',
    you: { id: 'a', preMove: null, conditionalMoves: [], flipAvailable: false, flipTargetId: null, status: 'active', revealed: ['r'] },
    players: [player('a', 213), player('b', bankB)],
    activeId: 'b',
    turnSecondsLeft: turn,
    rejoinVisible: false,
    result: null,
  }) as RoomView;

describe('shareUnchanged', () => {
  it('keeps the old objects for parts that did not change, and takes the new clock values', () => {
    const prev = view(50, 213);
    const next = shareUnchanged(prev, view(49, 212));
    expect(next.turnSecondsLeft).toBe(49);
    expect(next.you).toBe(prev.you);
    expect(next.settings).toBe(prev.settings);
    expect(next.players[0]).toBe(prev.players[0]); // unchanged Player
    expect(next.players[1]).not.toBe(prev.players[1]); // its bank moved
    expect(next.players[1].bankSeconds).toBe(212);
  });

  it('reuses the whole players array when nothing about the Players changed', () => {
    const prev = view(50, 213);
    const next = shareUnchanged(prev, view(49, 213));
    expect(next.players).toBe(prev.players);
  });

  it('passes the first snapshot through as is', () => {
    const first = view(60, 213);
    expect(shareUnchanged(null, first)).toBe(first);
  });
});