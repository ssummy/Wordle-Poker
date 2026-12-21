import { useCallback, useEffect, useState } from 'react';
import { parseInvite, serializeInvite } from '@wordle/shared';
import { useDictionary } from './dictionary';
import { NamePrompt, StartScreen } from './StartScreen';
import { SoloScreen } from './components/SoloScreen';
import { SetupScreen } from './components/SetupScreen';
import { DUPLICATE_NAME_MESSAGE, Lobby, ROOM_FULL_MESSAGE } from './components/Lobby';
import { PartyGame } from './components/party/PartyGame';
import { loadSession, partyClient, usePartyState } from './net';

export type Route =
  | { name: 'start' }
  | { name: 'solo' }
  | { name: 'setup' }
  | { name: 'join'; invite: string }
  | { name: 'lobby' }
  | { name: 'table' };

/** Maps a URL path to a route. Room links look like /join/<invite>. */
export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean);
  switch (parts[0]) {
    case 'solo':
      return { name: 'solo' };
    case 'setup':
      return { name: 'setup' };
    case 'lobby':
      return { name: 'lobby' };
    case 'table':
      return { name: 'table' };
    case 'join':
      return { name: 'join', invite: parts[1] ?? '' };
    default:
      return { name: 'start' };
  }
}

function useRoute(): [Route, (path: string) => void] {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = useCallback((to: string) => {
    window.history.pushState(null, '', to);
    setPath(to);
  }, []);
  return [parseRoute(path), navigate];
}

function RoomUnavailable({ onHome }: { onHome: () => void }) {
  return (
    <main style={{ maxWidth: 420, margin: '48px auto', textAlign: 'center' }}>
      <h2>Room unavailable</h2>
      <p>This room does not exist or has ended.</p>
      <button type="button" onClick={onHome}>
        Back to start
      </button>
    </main>
  );
}

function inviteRoomId(invite: string): string | null {
  try {
    return parseInvite(invite).roomId;
  } catch {
    return null;
  }
}

/** Maps a server error code to the message shown on the join form (Req 8.6, 8.7). */
function joinErrorMessage(error: { code: string; message: string } | null): string | null {
  if (!error) return null;
  switch (error.code) {
    case 'room_full':
      return ROOM_FULL_MESSAGE;
    case 'name_taken':
    case 'name_empty':
      return DUPLICATE_NAME_MESSAGE;
    default:
      return error.message;
  }
}

export function App() {
  const dictionary = useDictionary();
  const [route, navigate] = useRoute();
  const net = usePartyState();
  const view = net.view;
  const dictionaryReady = dictionary.status === 'ready';
  const words = dictionary.status === 'ready' ? dictionary.words : null;
  const allowed = dictionary.status === 'ready' ? dictionary.allowed : null;

  // Resume a stored session after a page reload (Req 16.2).
  useEffect(() => {
    if (view || net.status !== 'idle') return;
    const session = loadSession();
    if (!session) return;
    if (route.name === 'lobby' || route.name === 'table') partyClient.resume();
    else if (route.name === 'join' && inviteRoomId(route.invite) === session.roomId) partyClient.resume();
  }, [route, view, net.status]);

  // Keep the URL in step with the Room phase.
  const partyRoute = route.name === 'setup' || route.name === 'join' || route.name === 'lobby' || route.name === 'table';
  const target = view ? (view.phase === 'lobby' ? '/lobby' : '/table') : null;
  useEffect(() => {
    if (partyRoute && target && window.location.pathname !== target) navigate(target);
  }, [partyRoute, target, navigate]);

  const home = () => {
    partyClient.leave();
    navigate('/');
  };
  const loadingStart = (
    <StartScreen dictionary={dictionary} onSolo={() => {}} onParty={() => {}} />
  );

  if (partyRoute && view) {
    if (!words) return loadingStart;
    if (view.phase === 'lobby') {
      const link = `${window.location.origin}/join/${serializeInvite({ roomId: view.roomId, v: 1 })}`;
      return (
        <Lobby
          inviteLink={link}
          players={[...view.players]
            .sort((a, b) => a.seat - b.seat)
            .map((p) => ({ id: p.id, name: p.name, isHost: p.id === view.hostId }))}
          isHost={view.hostId === view.you.id}
          error={net.error?.message ?? null}
          onStart={() => partyClient.dispatch({ type: 'start' })}
        />
      );
    }
    return <PartyGame view={view} dictionary={words} allowed={allowed ?? new Set(words)} error={net.error} dispatch={(a) => partyClient.dispatch(a)} />;
  }

  switch (route.name) {
    case 'solo':
      return dictionaryReady ? <SoloScreen dictionary={dictionary.words} allowed={dictionary.allowed} /> : loadingStart;
    case 'setup':
      return dictionaryReady ? (
        <SetupScreen
          disabled={net.status === 'connecting'}
          error={net.error?.message ?? null}
          onBack={() => navigate('/')}
          onCreate={({ hostName, hudEnabled }) => partyClient.createRoom(hostName, hudEnabled)}
        />
      ) : (
        loadingStart
      );
    case 'join': {
      const roomId = inviteRoomId(route.invite);
      if (roomId === null || net.error?.code === 'room_unavailable') return <RoomUnavailable onHome={home} />;
      if (net.status === 'reconnecting') return <p style={{ textAlign: 'center' }}>Reconnecting…</p>;
      return (
        <>
          {dictionary.status === 'error' && <StartScreen dictionary={dictionary} onSolo={() => {}} onParty={() => {}} />}
          <NamePrompt
            disabled={!dictionaryReady || net.status === 'connecting'}
            error={joinErrorMessage(net.error)}
            onSubmit={(name) => partyClient.join(roomId, name)}
          />
        </>
      );
    }
    case 'lobby':
    case 'table':
      if (partyClient.hasSession()) {
        return <p style={{ textAlign: 'center' }}>Reconnecting…</p>;
      }
      return <RoomUnavailable onHome={home} />;
    default:
      return (
        <StartScreen
          dictionary={dictionary}
          onSolo={() => navigate('/solo')}
          onParty={() => navigate('/setup')}
        />
      );
  }
}
