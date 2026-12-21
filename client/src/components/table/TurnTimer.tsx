import { formatBank } from '@wordle/shared';

export interface TurnTimerProps {
  /** Interpolated Turn_Timer seconds. */
  turnSecondsLeft: number;
  /** Interpolated Time_Bank of the Active_Player. */
  bankSeconds: number;
}

/** Turn_Timer, replaced by a highlighted Time_Bank countdown at zero. Req 11.6, 18.7. */
export function TurnTimer({ turnSecondsLeft, bankSeconds }: TurnTimerProps) {
  if (turnSecondsLeft > 0) {
    return (
      <div className="turn-timer" role="timer" aria-label="Turn timer">
        {Math.ceil(turnSecondsLeft)}s
      </div>
    );
  }
  return (
    <div
      className="turn-timer bank-countdown"
      role="timer"
      aria-label="Time bank countdown"
      style={{ color: '#fff', background: '#c0392b', fontWeight: 700, borderRadius: 4, padding: '2px 8px' }}
    >
      {formatBank(bankSeconds)}
    </div>
  );
}
