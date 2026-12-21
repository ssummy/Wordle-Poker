import { useState } from 'react';
import { ErrorBanner } from '../StartScreen';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export const AT_LEAST_2_MESSAGE = 'At least 2 players are required to start the game.';
export const ROOM_FULL_MESSAGE = 'Room is full.';
export const DUPLICATE_NAME_MESSAGE = 'That name is empty or already used in this room. Please choose a different name.';

/** Copies text; falls back to a hidden textarea + execCommand when the Clipboard API is unavailable. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost?: boolean;
}

/** Room lobby: invite link, player list, and host start control (Req 8.2, 8.3, 8.6, 8.7, 8.9). */
export function Lobby(props: {
  inviteLink: string;
  players: LobbyPlayer[];
  isHost: boolean;
  /** 'roomFull' | 'duplicateName' or a custom message. */
  error?: 'roomFull' | 'duplicateName' | string | null;
  onStart: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [startError, setStartError] = useState<string | null>(null);

  async function copy() {
    const ok = await copyText(props.inviteLink);
    setCopyStatus(ok ? 'copied' : 'manual');
  }

  function start() {
    if (props.players.length < MIN_PLAYERS) {
      setStartError(AT_LEAST_2_MESSAGE);
      return;
    }
    setStartError(null);
    props.onStart();
  }

  const external =
    props.error === 'roomFull'
      ? ROOM_FULL_MESSAGE
      : props.error === 'duplicateName'
        ? DUPLICATE_NAME_MESSAGE
        : (props.error ?? null);
  const message = startError && props.players.length < MIN_PLAYERS ? startError : external;

  return (
    <main style={{ maxWidth: 480, margin: '48px auto' }}>
      <h2>Lobby</h2>
      {props.isHost && (
        <section>
          <input readOnly aria-label="Invite link" value={props.inviteLink} style={{ width: '100%' }} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" onClick={copy}>
            Copy invite link
          </button>
          <span role="status" aria-live="polite" style={{ marginLeft: 8 }}>
            {copyStatus === 'copied' && 'Link copied!'}
            {copyStatus === 'manual' && 'Copy failed. Select the link above and copy it manually.'}
          </span>
        </section>
      )}
      <h3>
        Players ({props.players.length}/{MAX_PLAYERS})
      </h3>
      <ul aria-label="Players">
        {props.players.map((p) => (
          <li key={p.id}>
            {p.name}
            {p.isHost ? ' (Host)' : ''}
          </li>
        ))}
      </ul>
      {message && <ErrorBanner message={message} />}
      {props.isHost ? (
        <button type="button" onClick={start}>
          Start game
        </button>
      ) : (
        <p>Waiting for the host to start the game…</p>
      )}
    </main>
  );
}
