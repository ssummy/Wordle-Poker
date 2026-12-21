export interface RejoinButtonProps {
  /** Player has already pressed it and awaits the next Round. */
  waiting: boolean;
  onRejoin: () => void;
}

/** Shown only to the eliminated viewer. Req 18.14, 18.15. */
export function RejoinButton({ waiting, onRejoin }: RejoinButtonProps) {
  if (waiting) {
    return (
      <div className="rejoin-waiting" role="status">
        Waiting to rejoin next round
      </div>
    );
  }
  return (
    <button type="button" className="rejoin-button" onClick={onRejoin}>
      Rejoin
    </button>
  );
}
