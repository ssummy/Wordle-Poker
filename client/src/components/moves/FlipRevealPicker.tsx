import type { MaskedTile } from '@wordle/shared';

export interface FlipRevealPickerProps {
  /** Name of the Player whose First_Guess can be flipped. */
  precedingName: string;
  /** Tiles of that Player's First_Guess as visible to this viewer. letter null means unrevealed. */
  firstGuessTiles: readonly MaskedTile[] | null;
  /** RoomView.you.flipAvailable. */
  flipAvailable: boolean;
  /** Eliminated Players cannot act (Req 18.13). */
  eliminated?: boolean;
  /** Called with the 0-based tile position (Req 13.6). */
  onFlip: (position: number) => void;
}

const BG = { green: '#538d4e', yellow: '#b59f3b', grey: '#3a3a3c' } as const;

/**
 * Pop-up shown to a Player holding a Flip_Reveal. It covers the table with a dimmed backdrop and
 * stays until one hidden tile of the other Player's First_Guess is picked. If every tile is already
 * face up there is nothing to flip, so it does not appear.
 */
export function FlipRevealPicker({
  precedingName,
  firstGuessTiles,
  flipAvailable,
  eliminated = false,
  onFlip,
}: FlipRevealPickerProps) {
  if (!flipAvailable || !firstGuessTiles || eliminated) return null;
  if (!firstGuessTiles.some((t) => t.letter === null)) return null;
  return (
    <div
      className="flip-prompt-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        background: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <section
        className="flip-reveal-picker"
        role="dialog"
        aria-modal="true"
        aria-label="Flip reveal"
        style={{
          background: 'var(--dialog-bg, #2d2d30)',
          color: 'var(--fg, #fff)',
          border: '3px solid #c0392b',
          borderRadius: 12,
          padding: 24,
          maxWidth: 460,
          width: '100%',
          boxSizing: 'border-box',
          textAlign: 'center',
          boxShadow: '0 12px 40px rgba(0,0,0,.7)',
        }}
      >
        <h2 style={{ margin: '0 0 6px', color: '#e74c3c' }}>Flip a card!</h2>
        <p style={{ margin: '0 0 16px' }}>
          {precedingName} played the Penalty Card. Pick one hidden letter of their first guess to flip over.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          {firstGuessTiles.map((t, i) => {
            const hidden = t.letter === null;
            return (
              <button
                key={i}
                type="button"
                aria-label={hidden ? `Flip tile ${i + 1}` : `Tile ${i + 1} already revealed`}
                disabled={!hidden}
                onClick={() => onFlip(i)}
                style={{
                  width: 64,
                  height: 76,
                  fontSize: 30,
                  color: '#fff',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  background: BG[t.color],
                  border: hidden ? '3px solid #ffd54a' : '3px solid transparent',
                  borderRadius: 6,
                  cursor: hidden ? 'pointer' : 'default',
                  opacity: hidden ? 1 : 0.6,
                  boxShadow: hidden ? '0 0 12px rgba(255,213,74,.7)' : 'none',
                }}
              >
                {t.letter ?? '?'}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}