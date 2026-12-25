import { useSyncExternalStore } from 'react';
import type { Action, RoomView } from '@wordle/shared';

/**
 * WebSocket client for Party_Mode. Wire protocol is documented at the top of server/gateway.ts.
 * Stores the latest RoomView, keeps a reconnect token in sessionStorage, and reconnects
 * automatically after a dropped connection (Req 16.1, 16.2).
 */

export type NetStatus = 'idle' | 'connecting' | 'open' | 'reconnecting';

export interface NetError {
  code: string;
  message: string;
}

export interface NetState {
  status: NetStatus;
  roomId: string | null;
  playerId: string | null;
  view: RoomView | null;
  error: NetError | null;
}

export interface Session {
  roomId: string;
  token: string;
}

export const SESSION_KEY = 'wordlepoker.session';

/** Actions a client may send after joining. `join` is sent through `join()` instead. */
export type GameAction = Exclude<Action, { type: 'join' }>;

type Listener = () => void;

/**
 * The server sends a full snapshot about once a second. Most of it has not changed, so any part equal
 * to what the screen already has keeps its old object. Components that compare by reference then skip
 * redrawing, which keeps taps on the on-screen keyboard responsive.
 */
export function shareUnchanged(prev: RoomView | null, next: RoomView): RoomView {
  if (!prev) return next;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const players = next.players.map((p) => {
    const old = prev.players.find((q) => q.id === p.id);
    return old && same(old, p) ? old : p;
  });
  const playersSame = players.length === prev.players.length && players.every((p, i) => p === prev.players[i]);
  return {
    ...next,
    players: playersSame ? prev.players : players,
    you: same(prev.you, next.you) ? prev.you : next.you,
    settings: same(prev.settings, next.settings) ? prev.settings : next.settings,
    winOrder: same(prev.winOrder, next.winOrder) ? prev.winOrder : next.winOrder,
  };
}

export function defaultUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws`;
}

export function loadSession(storage: Pick<Storage, 'getItem'> = sessionStorage): Session | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Session>;
    return typeof s.roomId === 'string' && typeof s.token === 'string' ? { roomId: s.roomId, token: s.token } : null;
  } catch {
    return null;
  }
}

/** Builds the JSON wire message for a game action. */
export function actionMessage(action: GameAction): { type: string; payload: Record<string, unknown> } {
  switch (action.type) {
    case 'guess':
    case 'queuePreMove':
      return { type: action.type, payload: { word: action.word } };
    case 'addConditionalMove':
      return { type: action.type, payload: { move: action.move } };
    case 'cancelConditionalMove':
      return { type: action.type, payload: { id: action.id } };
    case 'choosePenalty':
      return { type: action.type, payload: { letter: action.letter } };
    case 'flipReveal':
      return { type: action.type, payload: { position: action.position } };
    default:
      return { type: action.type, payload: {} };
  }
}

const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 5000;

export class PartyClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private state: NetState = { status: 'idle', roomId: null, playerId: null, view: null, error: null };
  private session: Session | null;
  /** Messages to send once the socket opens. */
  private outbox: string[] = [];
  private pendingJoinName: string | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retries = 0;
  private wantOpen = false;

  constructor(
    private readonly url: () => string = defaultUrl,
    private readonly storage: Storage | null = typeof sessionStorage === 'undefined' ? null : sessionStorage,
    private readonly makeSocket: (url: string) => WebSocket = (u) => new WebSocket(u),
  ) {
    this.session = this.storage ? loadSession(this.storage) : null;
  }

  // useSyncExternalStore plumbing
  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getState = (): NetState => this.state;

  hasSession(): boolean {
    return this.session !== null;
  }

  private set(patch: Partial<NetState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  clearError(): void {
    if (this.state.error) this.set({ error: null });
  }

  /** Creates a Room, then joins it as the Host. Req 8.1, 9.1. */
  createRoom(hostName: string, hudEnabled: boolean): void {
    this.pendingJoinName = hostName;
    this.set({ error: null });
    this.send('createRoom', { hudEnabled });
  }

  /** Joins an existing Room by id. Req 8.4. */
  join(roomId: string, name: string): void {
    this.set({ error: null });
    this.send('join', { roomId, name });
  }

  /** Resumes a stored session after a page reload. */
  resume(): void {
    if (!this.session || this.ws) return;
    this.set({ error: null, roomId: this.session.roomId });
    this.wantOpen = true;
    this.open(true);
    this.queue('reconnect', { roomId: this.session.roomId, token: this.session.token });
  }

  dispatch(action: GameAction): void {
    const m = actionMessage(action);
    this.send(m.type, m.payload);
  }

  /** Leaves the Room locally: forgets the session and closes the socket. */
  leave(): void {
    this.wantOpen = false;
    this.session = null;
    this.storage?.removeItem(SESSION_KEY);
    this.pendingJoinName = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.set({ status: 'idle', roomId: null, playerId: null, view: null, error: null });
  }

  private send(type: string, payload: Record<string, unknown>): void {
    this.wantOpen = true;
    this.queue(type, payload);
    this.open(false);
  }

  private queue(type: string, payload: Record<string, unknown>): void {
    const text = JSON.stringify({ type, payload });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(text);
    else this.outbox.push(text);
  }

  private open(reconnecting: boolean): void {
    if (this.ws) return;
    this.set({ status: reconnecting ? 'reconnecting' : 'connecting' });
    const ws = this.makeSocket(this.url());
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.retries = 0;
      this.set({ status: 'open' });
      const pending = this.outbox;
      this.outbox = [];
      pending.forEach((t) => ws.send(t));
    };
    ws.onmessage = (ev) => {
      if (this.ws === ws) this.onMessage(String(ev.data));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.onClosed();
    };
    ws.onerror = () => undefined;
  }

  private onClosed(): void {
    this.outbox = [];
    if (!this.wantOpen || !this.session) {
      this.set({ status: 'idle' });
      return;
    }
    // Reconnect with the stored token (Req 16.2).
    this.set({ status: 'reconnecting' });
    const delay = Math.min(RETRY_MIN_MS * 2 ** this.retries, RETRY_MAX_MS);
    this.retries += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      const s = this.session;
      if (!s || !this.wantOpen) return;
      this.open(true);
      this.queue('reconnect', { roomId: s.roomId, token: s.token });
    }, delay);
  }

  private onMessage(raw: string): void {
    let msg: { type?: unknown; payload?: unknown };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const payload = (msg.payload ?? {}) as Record<string, unknown>;
    switch (msg.type) {
      case 'roomCreated': {
        const roomId = String(payload.roomId);
        const name = this.pendingJoinName;
        this.pendingJoinName = null;
        this.set({ roomId });
        if (name !== null) this.send('join', { roomId, name });
        break;
      }
      case 'joined': {
        const roomId = String(payload.roomId);
        const token = String(payload.reconnectToken);
        this.session = { roomId, token };
        this.storage?.setItem(SESSION_KEY, JSON.stringify(this.session));
        this.set({ roomId, playerId: String(payload.playerId), error: null });
        break;
      }
      case 'view':
        {
          const incoming = payload as unknown as RoomView;
          this.set({ view: shareUnchanged(this.state.view, incoming), roomId: incoming.roomId });
        }
        break;
      case 'error': {
        const code = String(payload.code);
        const message = String(payload.message);
        // A rejected reconnect means the session is no longer usable.
        if (code === 'bad_token' || code === 'room_unavailable') {
          this.session = null;
          this.storage?.removeItem(SESSION_KEY);
          this.wantOpen = false;
        }
        this.set({ error: { code, message } });
        break;
      }
    }
  }
}

export const partyClient = new PartyClient();

export function usePartyState(client: PartyClient = partyClient): NetState {
  return useSyncExternalStore(client.subscribe, client.getState);
}
