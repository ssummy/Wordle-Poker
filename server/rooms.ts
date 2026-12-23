import { randomBytes } from 'node:crypto';
import { emptyStats } from '../shared/stats';
import type { Player, Result, Room } from '../shared/types';

/** Req 8.7 */
export const MAX_PLAYERS = 8;
/** Starting Time_Bank in seconds (Req 18.1). */
export const INITIAL_BANK_SECONDS = 213;
/** Grace period before the Host role transfers (Req 16.4). */
export const HOST_TRANSFER_MS = 120_000;
/** Time with no connected Players before a Room ends (Req 16.5). */
export const ROOM_EXPIRY_MS = 10 * 60_000;
/** Disconnect time after which a Player's turns are skipped (Req 16.3). */
export const SKIP_AFTER_MS = 120_000;
export const MAX_NAME_LENGTH = 24;

export type RoomError = { code: string; message: string };

/** 128-bit random token, base64url encoded (22 characters). Req 8.1. */
export function generateToken(): string {
  return randomBytes(16).toString('base64url');
}

export interface JoinOk {
  room: Room;
  player: Player;
  /** Secret reconnect token for this Player. Send only to that Player. */
  reconnectToken: string;
}

function fail<T>(code: string, message: string): Result<T, RoomError> {
  return { ok: false, error: { code, message } };
}

/**
 * In-memory Room registry. Time and token generation are injectable for testing.
 * Mutates Room objects in place; rejected operations leave them unchanged.
 */
export class RoomManager {
  private rooms = new Map<string, Room>();
  /** roomId -> (reconnectToken -> playerId) */
  private reconnect = new Map<string, Map<string, string>>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly newToken: () => string = generateToken,
  ) {}

  /** Creates a Room in the lobby with no Players. The Host joins via `join`. Req 8.1. */
  createRoom(hudEnabled: boolean): Room {
    let id = this.newToken();
    while (this.rooms.has(id)) id = this.newToken();
    const room: Room = {
      id,
      hostId: '',
      phase: 'lobby',
      settings: { hudEnabled, maxPlayers: 8 },
      players: [],
      round: 0,
      penaltyLetter: null,
      nextPenaltyLetter: null,
      winOrder: [],
      activeIndex: 0,
      turnStartedAt: 0,
      lastConnectedAt: this.now(),
    };
    this.rooms.set(id, room);
    this.reconnect.set(id, new Map());
    return room;
  }

  /** Snapshot of all live Rooms, for the timer service. */
  listRooms(): Room[] {
    return [...this.rooms.values()];
  }

  /** Looks up a Room. Unknown or expired Rooms are unavailable (Req 8.5, 16.5). */
  getRoom(roomId: string): Result<Room, RoomError> {
    this.expireIfNeeded(roomId);
    const room = this.rooms.get(roomId);
    if (!room || room.phase === 'ended') return fail('room_unavailable', 'Room is unavailable');
    return { ok: true, value: room };
  }

  /** Adds a Player to a lobby. Req 8.4, 8.6, 8.7. The first Player becomes Host. */
  join(roomId: string, rawName: string): Result<JoinOk, RoomError> {
    const found = this.getRoom(roomId);
    if (!found.ok) return found;
    const room = found.value;
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (name.length === 0) return fail('name_empty', 'Display name must not be empty');
    if (name.length > MAX_NAME_LENGTH) {
      return fail('name_too_long', `Display name must be at most ${MAX_NAME_LENGTH} characters`);
    }
    if (room.phase !== 'lobby') return fail('game_in_progress', 'The game has already started');
    if (room.players.some((p) => p.name === name)) {
      return fail('name_taken', 'That display name is already used in this Room');
    }
    if (room.players.length >= MAX_PLAYERS) return fail('room_full', 'Room is full');

    const now = this.now();
    const player: Player = {
      id: this.newToken(),
      name,
      seat: room.players.length,
      connected: true,
      disconnectedAt: null,
      status: 'active',
      bankSeconds: INITIAL_BANK_SECONDS,
      secretWord: '',
      guesses: [],
      boardState: 'playing',
      revealed: [],
      flipAvailable: false,
      flipTargetId: null,
      flippedTiles: [],
      preMove: null,
      conditionalMoves: [],
      firstGuessLastRound: null,
      roundsWon: 0,
      stats: emptyStats(),
    };
    room.players.push(player);
    if (room.hostId === '') room.hostId = player.id;
    room.lastConnectedAt = now;
    const reconnectToken = this.newToken();
    this.reconnect.get(room.id)!.set(reconnectToken, player.id);
    return { ok: true, value: { room, player, reconnectToken } };
  }

  /** Marks a Player disconnected. Req 16.2. */
  disconnect(roomId: string, playerId: string): Result<Room, RoomError> {
    const found = this.getRoom(roomId);
    if (!found.ok) return found;
    const room = found.value;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return fail('no_such_player', 'Player not found');
    if (player.connected) {
      const now = this.now();
      player.connected = false;
      player.disconnectedAt = now;
      if (!room.players.some((p) => p.connected)) room.lastConnectedAt = now;
    }
    return { ok: true, value: room };
  }

  /** Restores a Player's connection from a reconnect token. Req 16.2. */
  reconnectPlayer(roomId: string, token: string): Result<{ room: Room; player: Player }, RoomError> {
    const found = this.getRoom(roomId);
    if (!found.ok) return found;
    const room = found.value;
    const playerId = this.reconnect.get(roomId)?.get(token);
    const player = playerId === undefined ? undefined : room.players.find((p) => p.id === playerId);
    if (!player) return fail('bad_token', 'Invalid reconnect token');
    player.connected = true;
    player.disconnectedAt = null;
    room.lastConnectedAt = this.now();
    return { ok: true, value: { room, player } };
  }

  /**
   * Transfers the Host role when the Host has been disconnected for more than 120 s,
   * to the connected Player with the earliest Seat. Req 16.4. Returns true if changed.
   */
  transferHostIfNeeded(room: Room, now: number = this.now()): boolean {
    const host = room.players.find((p) => p.id === room.hostId);
    if (host && (host.connected || host.disconnectedAt === null || now - host.disconnectedAt <= HOST_TRANSFER_MS)) {
      return false;
    }
    const next = room.players
      .filter((p) => p.connected && p.id !== room.hostId)
      .sort((a, b) => a.seat - b.seat)[0];
    if (!next) return false;
    room.hostId = next.id;
    return true;
  }

  /** Ends and removes Rooms with no connected Players for 10 minutes. Req 16.5. Returns removed ids. */
  sweep(now: number = this.now()): string[] {
    const removed: string[] = [];
    for (const id of [...this.rooms.keys()]) {
      if (this.expireIfNeeded(id, now)) removed.push(id);
    }
    return removed;
  }

  private expireIfNeeded(roomId: string, now: number = this.now()): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (room.players.some((p) => p.connected)) return false;
    if (now - room.lastConnectedAt < ROOM_EXPIRY_MS) return false;
    room.phase = 'ended';
    this.rooms.delete(roomId);
    this.reconnect.delete(roomId);
    return true;
  }
}
