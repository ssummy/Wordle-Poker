import type { Room } from '../shared/types';
import type { EngineContext } from './engine';
import type { RoomManager } from './rooms';
import { tick } from './tick';

/** Req 18.19. Interval between `tick` calls. */
export const TICK_INTERVAL_MS = 250;

export interface TimerOptions {
  manager: RoomManager;
  ctx: EngineContext;
  /** Called after each Room is ticked. `changed` is true when tick altered the Room's state. */
  onTick?: (room: Room, changed: boolean, now: number) => void;
  /** Called once per interval after all Rooms are processed. */
  onCycleEnd?: (now: number) => void;
  intervalMs?: number;
  now?: () => number;
}

/** Runs one pass over all Rooms. Updates each Room object in place so references stay valid. */
export function tickAll(opts: TimerOptions, now: number): void {
  for (const room of opts.manager.listRooms()) {
    const next = tick(room, now, opts.ctx);
    let changed = false;
    if (next !== room) {
      const before = JSON.stringify(room);
      if (JSON.stringify(next) !== before) {
        Object.assign(room, next);
        changed = true;
      }
    }
    opts.onTick?.(room, changed, now);
  }
  opts.onCycleEnd?.(now);
}

/** Starts the timer service. Returns a function that stops it. */
export function startTimer(opts: TimerOptions): () => void {
  const clock = opts.now ?? Date.now;
  const handle = setInterval(() => {
    try {
      tickAll(opts, clock());
    } catch (e) {
      console.error('Timer cycle failed', e);
    }
  }, opts.intervalMs ?? TICK_INTERVAL_MS);
  return () => clearInterval(handle);
}
