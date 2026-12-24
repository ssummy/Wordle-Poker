// Shared types used by the client and the server. See design.md "Components and Interfaces".

export type Color = 'green' | 'yellow' | 'grey';
export type Pattern = [Color, Color, Color, Color, Color];

/** Constraints that define a Candidate_Set (Req 4-7, 17). */
export interface Constraints {
  guesses: { word: string; pattern: Pattern }[];
  /** Eliminated_Letters */
  eliminated: Set<string>;
  /** Known_Positions, length 5 */
  known: (string | null)[];
  /** Advanced_Dialog "present but excludes position". position is 0-based. */
  presentNotAt: { letter: string; position: number }[];
}

export interface Pie {
  grey: number;
  yellow: number;
  green: number;
  counts: { grey: number; yellow: number; green: number };
}

export interface MaskedTile {
  color: Color;
  letter: string | null;
  /** True when the letter is shown only because this one tile was flipped. Other copies stay hidden. */
  partial?: boolean;
}

/** Condition on one tile of the preceding Player's visible board. position is 0-based. */
export interface TileReq {
  position: number;
  letter?: string;
  color?: Color;
}

export interface ConditionalMove {
  id: string;
  requirements: TileReq[];
  guess: string;
}

export interface InvitePayload {
  roomId: string;
  v: 1;
}

export type Result<T, E = { code: string; message: string }> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type Action =
  | { type: 'join'; name: string }
  | { type: 'start' }
  | { type: 'guess'; word: string }
  | { type: 'queuePreMove'; word: string }
  | { type: 'cancelPreMove' }
  | { type: 'addConditionalMove'; move: ConditionalMove }
  | { type: 'cancelConditionalMove'; id: string }
  | { type: 'flipReveal'; position: number }
  | { type: 'rejoin' }
  | { type: 'nextRound' }
  | { type: 'choosePenalty'; letter: string }
  | { type: 'endGame' };

export type PlayerStatus = 'active' | 'eliminated' | 'waitingRejoin';
export type BoardState = 'playing' | 'won' | 'lost';
export type RoomPhase = 'lobby' | 'inRound' | 'roundEnd' | 'ended';

export interface RoomSettings {
  hudEnabled: boolean;
  maxPlayers: 8;
}

export interface Player {
  id: string;
  /** Unique, non-empty within the Room. */
  name: string;
  seat: number;
  connected: boolean;
  disconnectedAt: number | null;
  status: PlayerStatus;
  /** Time_Bank in seconds at the start of the current turn. Starts at 213. */
  bankSeconds: number;
  /** Server only. */
  secretWord: string;
  /** word is server only; patterns are public. */
  guesses: { word: string; pattern: Pattern }[];
  boardState: BoardState;
  /** Revealed_Letters this Round. */
  revealed: string[];
  flipAvailable: boolean;
  flipTargetId: string | null;
  /** Positions of this Player's First_Guess that others have flipped face up this Round. */
  flippedTiles: number[];
  /** Server only. */
  preMove: string | null;
  /** Ordered by priority. Server only. */
  conditionalMoves: ConditionalMove[];
  /** This Player's own First_Guess in the Round that just ended or is in progress (Req 13.2). */
  firstGuessLastRound: string | null;
  /** Rounds this Player has won (first to solve the word). */
  roundsWon: number;
  /** Server only. Running totals behind the end-of-game stats and awards. */
  stats: PlayerStats;
  /**
   * Server only. True when this Round's Revealed_Letters naturally contained E, so the
   * First_Guess grants a Flip_Reveal (Req 13.4, 13.5). Absent means false.
   */
  flipEligible?: boolean;
}

/** Running totals for one Player across the whole game. */
export interface PlayerStats {
  /** Guesses made. */
  guesses: number;
  /** Words ruled out by this Player's own guesses, summed over every guess. */
  wordsEliminated: number;
  /** Guesses that solved the word. */
  wins: number;
  /** Sum, over winning guesses, of the words still possible just before that guess. */
  remainingAtWinTotal: number;
  green: number;
  yellow: number;
  grey: number;
  /** Tiles on finished boards whose letter was face up. */
  faceUpTiles: number;
  /** Rounds this Player took part in. */
  rounds: number;
}

/** One line of the end-of-game stats. A null value means there is no data for it. */
export interface StatLine {
  key: string;
  label: string;
  value: number | null;
}

export interface Room {
  /** Unguessable token, also the invite link payload. */
  id: string;
  hostId: string;
  phase: RoomPhase;
  /** Fixed once the game starts (Req 9.4). */
  settings: RoomSettings;
  /** Ordered by Seat. */
  players: Player[];
  round: number;
  /** Penalty Card letter for this Round. Null in Round 1, when no flips apply. */
  penaltyLetter: string | null;
  /** Letter chosen by the second-place Player for the next Round. Null until chosen. */
  nextPenaltyLetter: string | null;
  /** Ids of Players who solved this Round's word, in order. The second entry is second place. */
  winOrder: string[];
  activeIndex: number;
  /** ms epoch, server clock. */
  turnStartedAt: number;
  /** For the 10 minute expiry (Req 16.5). */
  lastConnectedAt: number;
}

/** What a client receives. Contains no private data of other Players. */
export interface RoomView {
  roomId: string;
  phase: Room['phase'];
  round: number;
  /** This Round's Penalty Card letter, or null in Round 1. */
  penaltyLetter: string | null;
  /** Letter picked for the next Round, once the second-place Player has chosen. */
  nextPenaltyLetter: string | null;
  /** Ids of Players who solved the word this Round, in order. */
  winOrder: string[];
  settings: Room['settings'];
  /** Id of the Host, who starts the game and confirms the next Round (Req 11.9). */
  hostId: string;
  you: {
    id: string;
    preMove: string | null;
    conditionalMoves: ConditionalMove[];
    flipAvailable: boolean;
    /** Whose First_Guess the viewer may flip a tile of, while flipAvailable is true. */
    flipTargetId: string | null;
    status: Player['status'];
    /** The viewer's own Revealed_Letters this Round (shown as Face Up Letters). */
    revealed: string[];
  };
  players: {
    id: string;
    name: string;
    seat: number;
    connected: boolean;
    status: Player['status'];
    /** Already reduced by elapsed time at snapshot. */
    bankSeconds: number;
    /** Letters populated only per visibility rules. */
    board: { tiles: MaskedTile[] }[];
    /** This Player's face-up letters this Round. Face-up cards are public. */
    revealed: string[];
    boardState: Player['boardState'];
    /** Rounds this Player has won, shown as poker chips. */
    roundsWon: number;
  }[];
  activeId: string | null;
  turnSecondsLeft: number;
  /** True only for the eliminated viewer. */
  rejoinVisible: boolean;
  /** Set once the Host ends the game: the viewer's own stats and awards. */
  result: { stats: StatLine[]; awards: string[] } | null;
}
