import type { WebSocket, WebSocketServer } from 'ws';
import type { Action, ConditionalMove, Room } from '../shared/types';
import { applyAction } from './engine';
import type { EngineContext } from './engine';
import type { RoomManager } from './rooms';
import { viewFor } from './view';

/** Largest accepted client message in bytes. Larger messages are rejected (Req 16.6). */
export const MAX_MESSAGE_BYTES = 4096;
/** Snapshots are sent at least this often so clocks stay fresh (Req 10.5, 18.8). */
export const SNAPSHOT_INTERVAL_MS = 1000;
/** How often expired Rooms are swept (Req 16.5). */
export const SWEEP_INTERVAL_MS = 10_000;

/**
 * Wire protocol: JSON `{ type, payload }`.
 *
 * Client to server:
 *   createRoom {hudEnabled}            -> roomCreated {roomId}
 *   join {roomId, name}                -> joined {roomId, playerId, reconnectToken}, then view
 *   reconnect {roomId, token}          -> joined {roomId, playerId, reconnectToken}, then view
 *   start | nextRound | endGame | rejoin | cancelPreMove   (no payload)
 *   guess {word} | queuePreMove {word} | addConditionalMove {move}
 *   cancelConditionalMove {id} | flipReveal {position} | choosePenalty {letter}
 * Server to client: roomCreated, joined, view (RoomView), error {code, message}.
 */
type Json = Record<string, unknown>;

interface Connection {
  roomId: string;
  playerId: string;
}

const ACTION_TYPES = new Set([
  'start',
  'nextRound',
  'rejoin',
  'cancelPreMove',
  'guess',
  'queuePreMove',
  'addConditionalMove',
  'cancelConditionalMove',
  'flipReveal',
  'choosePenalty',
  'endGame',
]);

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Builds a typed Action from a validated message, or returns an error string. */
export function parseAction(type: string, payload: Json): Action | string {
  switch (type) {
    case 'start':
    case 'nextRound':
    case 'endGame':
    case 'rejoin':
    case 'cancelPreMove':
      return { type } as Action;
    case 'guess':
    case 'queuePreMove':
      return typeof payload.word === 'string' && payload.word.length <= 16
        ? ({ type, word: payload.word } as Action)
        : 'word must be a string';
    case 'cancelConditionalMove':
      return typeof payload.id === 'string' && payload.id.length <= 64
        ? { type, id: payload.id }
        : 'id must be a string';
    case 'choosePenalty':
      return typeof payload.letter === 'string' && /^[a-zA-Z]$/.test(payload.letter)
        ? { type, letter: payload.letter }
        : 'letter must be a single a-z letter';
    case 'flipReveal':
      return typeof payload.position === 'number' ? { type, position: payload.position } : 'position must be a number';
    case 'addConditionalMove':
      return isObject(payload.move) ? { type, move: payload.move as unknown as ConditionalMove } : 'move must be an object';
    default:
      return 'unknown message type';
  }
}

export class Gateway {
  private conns = new Map<WebSocket, Connection>();
  private sockets = new Map<string, WebSocket>(); // playerId -> current socket
  private lastSent = new Map<string, number>(); // roomId -> ms
  private lastSweep = 0;

  constructor(
    private readonly manager: RoomManager,
    private readonly ctx: EngineContext,
    private readonly now: () => number = Date.now,
  ) {}

  attach(wss: WebSocketServer): void {
    wss.on('connection', (ws) => this.onConnection(ws));
  }

  private onConnection(ws: WebSocket): void {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return this.sendError(ws, 'bad_message', 'Binary messages are not supported');
      const buf = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as Buffer);
      if (buf.length > MAX_MESSAGE_BYTES) {
        this.sendError(ws, 'message_too_large', 'Message is too large');
        ws.close(1009, 'Message too large');
        return;
      }
      try {
        this.handleMessage(ws, buf.toString('utf8'));
      } catch {
        this.sendError(ws, 'internal_error', 'Could not process message');
      }
    });
    ws.on('close', () => this.onClose(ws));
    ws.on('error', () => undefined);
  }

  /** Validates and routes one raw client message. Exposed for testing. */
  handleMessage(ws: WebSocket, raw: string): void {
    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.sendError(ws, 'bad_message', 'Message is not valid JSON');
    }
    if (!isObject(msg) || typeof msg.type !== 'string') {
      return this.sendError(ws, 'bad_message', 'Message must have a string type');
    }
    const payload: Json = msg.payload === undefined ? {} : isObject(msg.payload) ? msg.payload : (null as never);
    if (payload === null) return this.sendError(ws, 'bad_message', 'payload must be an object');
    const type = msg.type;

    if (type === 'createRoom') {
      if (typeof payload.hudEnabled !== 'boolean') return this.sendError(ws, 'bad_message', 'hudEnabled must be a boolean');
      const room = this.manager.createRoom(payload.hudEnabled);
      return this.send(ws, 'roomCreated', { roomId: room.id });
    }
    if (type === 'join') {
      if (typeof payload.roomId !== 'string' || typeof payload.name !== 'string') {
        return this.sendError(ws, 'bad_message', 'roomId and name must be strings');
      }
      const r = this.manager.join(payload.roomId, payload.name);
      if (!r.ok) return this.sendError(ws, r.error.code, r.error.message);
      this.bind(ws, r.value.room, r.value.player.id);
      this.send(ws, 'joined', { roomId: r.value.room.id, playerId: r.value.player.id, reconnectToken: r.value.reconnectToken });
      return this.broadcast(r.value.room);
    }
    if (type === 'reconnect') {
      if (typeof payload.roomId !== 'string' || typeof payload.token !== 'string') {
        return this.sendError(ws, 'bad_message', 'roomId and token must be strings');
      }
      const r = this.manager.reconnectPlayer(payload.roomId, payload.token);
      if (!r.ok) return this.sendError(ws, r.error.code, r.error.message);
      this.bind(ws, r.value.room, r.value.player.id);
      this.send(ws, 'joined', { roomId: r.value.room.id, playerId: r.value.player.id, reconnectToken: payload.token });
      return this.broadcast(r.value.room);
    }
    if (!ACTION_TYPES.has(type)) return this.sendError(ws, 'bad_message', 'Unknown message type');

    const conn = this.conns.get(ws);
    if (!conn) return this.sendError(ws, 'not_joined', 'Join a Room first');
    const found = this.manager.getRoom(conn.roomId);
    if (!found.ok) return this.sendError(ws, found.error.code, found.error.message);
    const action = parseAction(type, payload);
    if (typeof action === 'string') return this.sendError(ws, 'bad_message', action);

    const room = found.value;
    const result = applyAction(room, conn.playerId, action, this.now(), this.ctx);
    if (!result.ok) return this.sendError(ws, result.error.code, result.error.message);
    Object.assign(room, result.value);
    this.broadcast(room);
  }

  private bind(ws: WebSocket, room: Room, playerId: string): void {
    const old = this.sockets.get(playerId);
    if (old && old !== ws) {
      this.conns.delete(old);
      old.close(4000, 'Replaced by a newer connection');
    }
    this.conns.set(ws, { roomId: room.id, playerId });
    this.sockets.set(playerId, ws);
  }

  private onClose(ws: WebSocket): void {
    const conn = this.conns.get(ws);
    this.conns.delete(ws);
    if (!conn || this.sockets.get(conn.playerId) !== ws) return;
    this.sockets.delete(conn.playerId);
    const r = this.manager.disconnect(conn.roomId, conn.playerId);
    if (!r.ok) return;
    this.manager.transferHostIfNeeded(r.value, this.now());
    this.broadcast(r.value);
  }

  /** Sends each connected Player their own view of the Room. */
  broadcast(room: Room): void {
    const now = this.now();
    this.lastSent.set(room.id, now);
    for (const p of room.players) {
      const ws = this.sockets.get(p.id);
      if (ws && ws.readyState === ws.OPEN) this.send(ws, 'view', viewFor(room, p.id, now));
    }
  }

  /** Timer hook: host transfer, snapshot on change or once per second. Req 10.5, 16.4. */
  onTick(room: Room, changed: boolean, now: number): void {
    const transferred = this.manager.transferHostIfNeeded(room, now);
    const last = this.lastSent.get(room.id) ?? 0;
    if (changed || transferred || now - last >= SNAPSHOT_INTERVAL_MS) this.broadcast(room);
  }

  /** Timer hook: periodically removes expired Rooms. Req 16.5. */
  onCycleEnd(now: number): void {
    if (now - this.lastSweep < SWEEP_INTERVAL_MS) return;
    this.lastSweep = now;
    for (const id of this.manager.sweep(now)) this.lastSent.delete(id);
  }

  private send(ws: WebSocket, type: string, payload: unknown): void {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type, payload }));
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, 'error', { code, message });
  }
}
