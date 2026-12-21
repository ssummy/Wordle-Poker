import { useState, type FormEvent } from 'react';
import type { DictionaryState } from './dictionary';

export const MAX_NAME_LENGTH = 20;

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div role="alert" style={{ background: 'var(--error-bg)', color: 'var(--error-fg)', padding: '8px 12px', margin: '12px 0' }}>
      {message}
    </div>
  );
}

/** Start screen offering Solo_Mode and Party_Mode (Req 3.1). Starting is disabled without a Dictionary (Req 1.4). */
export function StartScreen(props: {
  dictionary: DictionaryState;
  onSolo: () => void;
  onParty: () => void;
}) {
  const { dictionary } = props;
  const disabled = dictionary.status !== 'ready';
  return (
    <main style={{ maxWidth: 420, margin: '48px auto', textAlign: 'center' }}>
      <h1>Wordle Practice Game</h1>
      {dictionary.status === 'error' && <ErrorBanner message={`${dictionary.message} Starting a game is disabled.`} />}
      {dictionary.status === 'loading' && <p>Loading word list…</p>}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button type="button" disabled={disabled} onClick={props.onSolo}>
          Solo Practice
        </button>
        <button type="button" disabled={disabled} onClick={props.onParty}>
          Party Mode
        </button>
      </div>
    </main>
  );
}

/** Prompts for a display name when opening a Room link (Req 3.4). */
export function NamePrompt(props: {
  disabled?: boolean;
  error?: string | null;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError('Please enter a display name.');
      return;
    }
    setLocalError(null);
    props.onSubmit(trimmed);
  }

  const error = localError ?? props.error ?? null;
  return (
    <form onSubmit={submit} style={{ maxWidth: 360, margin: '48px auto', textAlign: 'center' }}>
      <h2>Join room</h2>
      <label>
        Display name{' '}
        <input
          autoFocus
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
        />
      </label>{' '}
      <button type="submit" disabled={props.disabled}>
        Join
      </button>
      {error && <ErrorBanner message={error} />}
    </form>
  );
}

