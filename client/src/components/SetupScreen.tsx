import { useState, type FormEvent } from 'react';
import { ErrorBanner, MAX_NAME_LENGTH } from '../StartScreen';

/** Setup_Screen for Party_Mode: host name and Practice_HUD toggle (Req 3.3, 9.1). */
export function SetupScreen(props: {
  disabled?: boolean;
  error?: string | null;
  initialHudEnabled?: boolean;
  onCreate: (opts: { hostName: string; hudEnabled: boolean }) => void;
  onBack?: () => void;
}) {
  const [name, setName] = useState('');
  const [hudEnabled, setHudEnabled] = useState(props.initialHudEnabled ?? false);
  const [localError, setLocalError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError('Please enter a display name.');
      return;
    }
    setLocalError(null);
    props.onCreate({ hostName: trimmed, hudEnabled });
  }

  const error = localError ?? props.error ?? null;
  return (
    <form onSubmit={submit} style={{ maxWidth: 400, margin: '48px auto' }}>
      <h2>Create room</h2>
      <p>
        <label>
          Your display name{' '}
          <input
            autoFocus
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </p>
      <p>
        <label>
          <input
            type="checkbox"
            checked={hudEnabled}
            onChange={(e) => setHudEnabled(e.target.checked)}
          />{' '}
          Enable Practice HUD for all players
        </label>
      </p>
      {error && <ErrorBanner message={error} />}
      <div style={{ display: 'flex', gap: 12 }}>
        {props.onBack && (
          <button type="button" onClick={props.onBack}>
            Back
          </button>
        )}
        <button type="submit" disabled={props.disabled}>
          Create room
        </button>
      </div>
    </form>
  );
}
