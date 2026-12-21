import type { Color, MaskedTile } from '@wordle/shared';

const BG: Record<Color, string> = { green: '#538d4e', yellow: '#b59f3b', grey: '#3a3a3c' };

export interface MiniBoardProps {
  rows: { tiles: MaskedTile[] }[];
  /** The viewer's own face-up letters; matching tiles get a dotted outline. Only set on the viewer's own board. */
  faceUp?: ReadonlySet<string>;
}

/** Small 6 by 5 grid showing Tile_Colors, with the letter on tiles that are face up. Req 10.4. */
export function MiniBoard({ rows, faceUp }: MiniBoardProps) {
  return (
    <div className="mini-board" role="img" aria-label={`${rows.length} guesses`} style={{ display: 'grid', gap: 2 }}>
      {Array.from({ length: 6 }, (_, r) => (
        <div key={r} className="mini-row" style={{ display: 'flex', gap: 2 }}>
          {Array.from({ length: 5 }, (_, c) => {
            const tile = rows[r]?.tiles[c];
            const color = tile?.color;
            return (
              <div
                key={c}
                className="mini-tile"
                data-color={color}
                style={{
                  width: 20,
                  height: 20,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: '#fff',
                  textTransform: 'uppercase',
                  background: color ? BG[color] : 'transparent',
                  border: color ? 'none' : '1px solid #8fb89a',
                  ...(tile?.letter && faceUp?.has(tile.letter) ? { outline: '1px dotted #fff', outlineOffset: -3 } : null),
                }}
              >
                {tile?.letter ?? ''}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}