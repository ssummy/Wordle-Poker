/** Highlight drawn on the Active_Player's Seat. Req 10.7, 10.8. */
export function Spotlight() {
  return (
    <div
      className="spotlight"
      data-testid="spotlight"
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: -4,
        borderRadius: 12,
        pointerEvents: 'none',
        boxShadow: '0 0 16px 4px rgba(255, 215, 0, 0.8)',
        border: '2px solid gold',
      }}
    />
  );
}
