import { maskBoard } from '../shared/mask';
import { computeAwards, metricValues } from '../shared/stats';
import { bankRemaining, turnTimeLeft } from '../shared/timebank';
import type { MaskedTile, Player, Room, RoomView } from '../shared/types';

const ALL_LETTERS = new Set('abcdefghijklmnopqrstuvwxyz');

/**
 * Builds the RoomView for one viewer. This is the single place where private data is removed
 * (Req 12.6): other Players' Secret_Words, unrevealed letters, Pre_Moves, and Conditional_Moves
 * never appear. The viewer sees all letters of their own Guesses (Req 12.4).
 *
 * `now` (ms epoch, server clock) is used to report the current Time_Bank and Turn_Timer (Req 18.6).
 */
export function viewFor(room: Room, playerId: string, now: number): RoomView {
  const viewer = room.players.find((p) => p.id === playerId);
  if (!viewer) throw new Error('viewFor: unknown player');

  const inRound = room.phase === 'inRound';
  const active: Player | undefined = inRound ? room.players[room.activeIndex] : undefined;
  const clock = { turnStartedAt: room.turnStartedAt, submittedAt: null };

  return {
    roomId: room.id,
    phase: room.phase,
    round: room.round,
    penaltyLetter: room.penaltyLetter,
    result:
      room.phase === 'ended'
        ? { stats: metricValues(viewer.stats), awards: computeAwards(room.players.filter((p) => p.stats.rounds > 0))[viewer.id] ?? [] }
        : null,
    nextPenaltyLetter: room.nextPenaltyLetter,
    winOrder: [...room.winOrder],
    settings: { ...room.settings },
    hostId: room.hostId,
    you: {
      id: viewer.id,
      preMove: viewer.preMove,
      conditionalMoves: viewer.conditionalMoves.map((m) => ({
        id: m.id,
        guess: m.guess,
        requirements: m.requirements.map((r) => ({ ...r })),
      })),
      flipAvailable: viewer.flipAvailable,
      flipTargetId: viewer.flipAvailable ? viewer.flipTargetId : null,
      status: viewer.status,
      revealed: [...viewer.revealed],
    },
    players: room.players.map((p) => {
      const revealed = p.id === viewer.id ? ALL_LETTERS : new Set(p.revealed);
      return {
        id: p.id,
        name: p.name,
        seat: p.seat,
        connected: p.connected,
        status: p.status,
        // Only the Active_Player's bank is draining during the turn (Req 18.3).
        bankSeconds: p === active ? bankRemaining(p.bankSeconds, clock, now) : p.bankSeconds,
        board: maskBoard(p.guesses, revealed, p.flippedTiles).map((tiles): { tiles: MaskedTile[] } => ({ tiles })),
        boardState: p.boardState,
        roundsWon: p.roundsWon,
        revealed: [...p.revealed],
      };
    }),
    activeId: active && active.status === 'active' ? active.id : null,
    turnSecondsLeft: active && active.status === 'active' ? turnTimeLeft(clock, now) : 0,
    rejoinVisible: viewer.status === 'eliminated',
  };
}
