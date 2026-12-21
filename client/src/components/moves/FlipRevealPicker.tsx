import type { MaskedTile } from '@wordle/shared';

export interface FlipRevealPickerProps {
  precedingName: string;
  /** Tiles of the preceding Player's First_Guess as visible to this viewer. letter null means unrevealed. */
  firstGuessTiles: readonly MaskedTile[] | null;
  /** RoomView.you.flipAvailable. */
  flipAvailable: boolean;
  /** Eliminated Players cannot act (Req 18.13). */
  eliminated?: boolean;
  /** Called with the 0-based tile position (Req 13.6). */
  onFlip: (position: number) => void;
}

const BG = { green: '#538d4e', yellow: '#b59f3b', grey: '#3a3a3c' } as const;

/** Lets a Player holding a Flip_Reveal pick one unrevealed tile of the preceding Player's First_Guess. */
export function FlipRevealPicker({
  precedingName,
  firstGuessTiles,
  flipAvailable,
  eliminated = false,
  onFlip,
}: FlipRevealPickerProps) {
  if (!flipAvailable || !firstGuessTiles) return null;
  return (
    <section className="flip-reveal-picker" aria-label="Flip reveal">
      <p>Flip one hidden tile of {precedingName}&apos;s first guess:</p>
      <div style={{ display: 'flex', gap: 4 }}>
        {firstGuessTiles.map((t, i) => {
          const hidden = t.letter === null;
          return (
            <button
              key={i}
              type="button"
              aria-label={hidden ? `Flip tile ${i + 1}` : `Tile ${i + 1} already revealed`}
              disabled={eliminated || !hidden}
              onClick={() => onFlip(i)}
              style={{
                width: 40,
                height: 40,
                color: '#fff',
                fontWeight: 700,
                textTransform: 'uppercase',
                background: BG[t.color],
              }}
            >
              {t.letter ?? '?'}
            </button>
          );
        })}
      </div>
    </section>
  );
}
