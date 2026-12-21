import type { Color, ConditionalMove, InvitePayload, MaskedTile, TileReq } from './types';

/** Thrown by `parseMove` and `parseInvite` on malformed input. */
export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

/**
 * Req 15.3, 15.6, 15.7. True iff every requirement is met by the most recent row of the
 * visible board. A requirement naming a letter is met only by a tile whose letter is visible
 * (non-null) and equal. A requirement naming a color is met only by a tile of that color.
 * A requirement naming neither is always met if the tile exists.
 */
export function conditionMet(reqs: TileReq[], view: MaskedTile[][]): boolean {
  if (reqs.length === 0) return true;
  const row = view[view.length - 1];
  if (!row) return false;
  return reqs.every((r) => {
    const tile = row[r.position];
    if (!tile) return false;
    if (r.letter !== undefined && (tile.letter === null || tile.letter !== r.letter)) return false;
    if (r.color !== undefined && tile.color !== r.color) return false;
    return true;
  });
}

const COLOR_TO_CODE: Record<Color, string> = { green: 'g', yellow: 'y', grey: 'x' };
const CODE_TO_COLOR: Record<string, Color> = { g: 'green', y: 'yellow', x: 'grey' };

/**
 * Format: `guess|pos:letter:color,pos:letter:color|id` with `_` for an absent letter or color,
 * for example `crane|0:c:g,2:_:y|m1`. The id is percent-encoded. Colors: g, y, x (grey).
 */
export function serializeMove(m: ConditionalMove): string {
  const reqs = m.requirements
    .map((r) => `${r.position}:${r.letter ?? '_'}:${r.color ? COLOR_TO_CODE[r.color] : '_'}`)
    .join(',');
  return `${m.guess}|${reqs}|${encodeURIComponent(m.id)}`;
}

export function parseMove(s: string): ConditionalMove {
  if (typeof s !== 'string') throw new ParseError('Move must be a string');
  const parts = s.split('|');
  if (parts.length !== 2 && parts.length !== 3) throw new ParseError('Expected guess|requirements[|id]');
  const [guess, reqText, idText = ''] = parts;
  if (!/^[a-z]{5}$/.test(guess)) throw new ParseError('Guess must be five letters a to z');
  let id: string;
  try {
    id = decodeURIComponent(idText);
  } catch {
    throw new ParseError('Invalid id encoding');
  }
  const requirements: TileReq[] = [];
  if (reqText !== '') {
    for (const item of reqText.split(',')) {
      const f = item.split(':');
      if (f.length !== 3) throw new ParseError(`Malformed requirement "${item}"`);
      const [p, l, c] = f;
      if (!/^[0-4]$/.test(p)) throw new ParseError(`Invalid position "${p}"`);
      const req: TileReq = { position: Number(p) };
      if (l !== '_') {
        if (!/^[a-z]$/.test(l)) throw new ParseError(`Invalid letter "${l}"`);
        req.letter = l;
      }
      if (c !== '_') {
        const color = CODE_TO_COLOR[c];
        if (!color) throw new ParseError(`Invalid color "${c}"`);
        req.color = color;
      }
      requirements.push(req);
    }
  }
  return { id, requirements, guess };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function utf8Bytes(text: string): number[] {
  const enc = encodeURIComponent(text);
  const out: number[] = [];
  for (let i = 0; i < enc.length; i++) {
    if (enc[i] === '%') {
      out.push(parseInt(enc.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      out.push(enc.charCodeAt(i));
    }
  }
  return out;
}

function toBase64Url(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

function fromBase64Url(text: string): number[] {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new ParseError('Invalid base64url');
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let j = 0; j < 4; j++) n = (n << 6) | (j < chunk.length ? B64.indexOf(chunk[j]) : 0);
    bytes.push((n >> 16) & 255);
    if (chunk.length > 2) bytes.push((n >> 8) & 255);
    if (chunk.length > 3) bytes.push(n & 255);
  }
  return bytes;
}

/** Encodes `{ roomId, v: 1 }` as base64url JSON. */
export function serializeInvite(p: InvitePayload): string {
  return toBase64Url(utf8Bytes(JSON.stringify({ roomId: p.roomId, v: p.v })));
}

export function parseInvite(s: string): InvitePayload {
  if (typeof s !== 'string') throw new ParseError('Invite must be a string');
  const bytes = fromBase64Url(s);
  let json: unknown;
  try {
    const pct = bytes.map((b) => '%' + b.toString(16).padStart(2, '0')).join('');
    json = JSON.parse(decodeURIComponent(pct));
  } catch {
    throw new ParseError('Invite is not valid JSON');
  }
  if (
    typeof json !== 'object' ||
    json === null ||
    typeof (json as { roomId?: unknown }).roomId !== 'string' ||
    (json as { roomId: string }).roomId === '' ||
    (json as { v?: unknown }).v !== 1
  ) {
    throw new ParseError('Invalid invite payload');
  }
  return { roomId: (json as { roomId: string }).roomId, v: 1 };
}
