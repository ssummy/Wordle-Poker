import { useCallback, useMemo, useState } from 'react';
import { validateGuess, type ConditionalMove, type RoomView } from '@wordle/shared';
import { Keyboard, letterStatuses } from '../Keyboard';
import { ConditionGrid, FlipRevealPicker, PreMovePanel } from '../moves';
import { PokerTable, topSeatFree } from '../table';
import type { GameAction, NetError } from '../../net';
import { PartyHud } from './partyHud';
import { FaceUpLetters } from './FaceUpLetters';
import { GameOver } from './GameOver';

export interface PartyGameProps {
  view: RoomView;
  dictionary: string[];
  allowed: ReadonlySet<string>;
  error: NetError | null;
  dispatch: (action: GameAction) => void;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/**
 * Full-screen pop-up shown to the second-place Player until they pick the next Penalty Card.
 * It sits in front of the table with a dimmed backdrop so it is hard to miss.
 */
export function PenaltyPrompt({ onChoose }: { onChoose: (letter: string) => void }) {
  return (
    <div
      className="penalty-prompt-backdrop"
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
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose the next Penalty Card"
        style={{
          background: 'var(--dialog-bg, #2d2d30)',
          color: 'var(--fg, #fff)',
          border: '3px solid #c0392b',
          borderRadius: 12,
          padding: 24,
          maxWidth: 440,
          width: '100%',
          boxSizing: 'border-box',
          textAlign: 'center',
          boxShadow: '0 12px 40px rgba(0,0,0,.7)',
        }}
      >
        <h2 style={{ margin: '0 0 6px', color: '#e74c3c' }}>Penalty Card!</h2>
        <p style={{ margin: '0 0 14px' }}>
          You finished second. Pick the letter that will be the Penalty Card next round.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {ALPHABET.map((l) => (
            <button
              key={l}
              type="button"
              aria-label={'Choose ' + l.toUpperCase()}
              onClick={() => onChoose(l)}
              style={{
                width: 40,
                height: 48,
                fontSize: 20,
                fontWeight: 700,
                textTransform: 'uppercase',
                background: '#c0392b',
                color: '#fff',
                border: '2px solid #7f1d14',
                borderRadius: 5,
                cursor: 'pointer',
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
/** Round results with the Host's "next round" confirmation (Req 11.5, 11.9). */
export function RoundResults({
  view,
  onNextRound,
  onEndGame,
  onChoosePenalty,
}: {
  view: RoomView;
  onNextRound: () => void;
  onEndGame?: () => void;
  onChoosePenalty?: (letter: string) => void;
}) {
  const isHost = view.hostId === view.you.id;
  const seats = [...view.players].sort((a, b) => a.seat - b.seat);
  const label = (p: RoomView['players'][number]) =>
    p.status === 'eliminated' || p.boardState === 'lost' ? 'lost' : p.boardState === 'won' ? `won in ${p.board.length}` : p.boardState;
  return (
    <section className="round-results" aria-label="Round results" style={{ textAlign: 'center' }}>
      <h2>Round {view.round} complete</h2>
      <ul>
        {seats.map((p) => (
          <li key={p.id}>
            {p.name}: {label(p)}
          </li>
        ))}
      </ul>
      {view.winOrder[1] !== undefined && (
        <div className="penalty-choice" style={{ margin: '12px 0' }}>
          {view.winOrder[1] === view.you.id ? (
            <>
              <p>You finished second. Choose the Penalty Card for the next Round:</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center' }}>
                {'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-label={"Choose " + l.toUpperCase()}
                    onClick={() => onChoosePenalty?.(l)}
                    style={{
                      width: 32,
                      height: 36,
                      textTransform: 'uppercase',
                      fontWeight: 700,
                      background: view.nextPenaltyLetter === l ? '#c0392b' : undefined,
                      color: view.nextPenaltyLetter === l ? '#fff' : undefined,
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>
              {view.players.find((p) => p.id === view.winOrder[1])?.name ?? 'The second-place Player'} is choosing the
              Penalty Card
              {view.nextPenaltyLetter ? ": " + view.nextPenaltyLetter.toUpperCase() : "..."}
            </p>
          )}
        </div>
      )}
      {isHost ? (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button type="button" onClick={onNextRound}>
            Start next round
          </button>
          <button type="button" onClick={onEndGame}>
            End game
          </button>
        </div>
      ) : (
        <p>Waiting for the host to start the next round…</p>
      )}
    </section>
  );
}

/** Party_Mode table screen: poker table, guess input, queued moves, HUD, and round results. */
export function PartyGame({ view, dictionary, allowed, error, dispatch }: PartyGameProps) {
  const [current, setCurrent] = useState('');
  const [localMessage, setLocalMessage] = useState<string | null>(null);
  const [gridOpen, setGridOpen] = useState(false);

  const seats = [...view.players].sort((a, b) => a.seat - b.seat);
  const meIndex = seats.findIndex((p) => p.id === view.you.id);
  const me = seats[meIndex];
  const preceding = seats.length > 1 ? seats[(meIndex - 1 + seats.length) % seats.length] : null;
  const inRound = view.phase === 'inRound';
  const isActive = inRound && view.activeId === view.you.id;

  const onLetter = useCallback((l: string) => {
    setLocalMessage(null);
    setCurrent((c) => (c.length < 5 ? c + l : c));
  }, []);
  const onBackspace = useCallback(() => {
    setLocalMessage(null);
    setCurrent((c) => c.slice(0, -1));
  }, []);
  const onEnter = useCallback(() => {
    const checked = validateGuess(current, allowed);
    if (!checked.ok) {
      setLocalMessage(checked.error.message);
      return;
    }
    setLocalMessage(null);
    setCurrent('');
    dispatch({ type: 'guess', word: current });
  }, [current, allowed, dispatch]);

  const confirmMove = (move: ConditionalMove) => {
    dispatch({ type: 'addConditionalMove', move });
    setGridOpen(false);
  };

  // The Penalty Card only matters for First_Guesses, so it goes away once every active Player has guessed.
  const penaltyVisible = inRound && view.players.some((p) => p.status === 'active' && p.board.length === 0);

  // Face up letters shown belong to the player whose turn it is, or to you between turns.
  const faceUpOwner = view.players.find((p) => p.id === view.activeId) ?? me ?? view.players[0];

  // Key colors come from the viewer's own board, where every letter is visible.
  const keyStatuses = letterStatuses(
    (me?.board ?? []).map((row) => ({
      word: row.tiles.map((t) => t.letter ?? ' ').join(''),
      pattern: row.tiles.map((t) => t.color),
    })),
  );

  // With nobody at the top-center spot, the Face Up Letters take it, bigger.
  const topFree = topSeatFree(seats.length);
  const showFaceUp = inRound || view.phase === 'roundEnd';
  const faceUpPanel = (
    <FaceUpLetters
      players={view.players}
      viewerId={view.you.id}
      ownerId={faceUpOwner.id}
      penaltyLetter={penaltyVisible ? view.penaltyLetter : null}
      large={topFree}
      roundOne={view.round === 1}
    />
  );

  // The second-place Player must pick the next Penalty Card; the pop-up stays until they do.
  const mustChoosePenalty =
    view.phase === 'roundEnd' && view.winOrder[1] === view.you.id && view.nextPenaltyLetter === null;

  // The Player whose card the viewer may flip. The server says who, which is not always the previous seat.
  const flipTarget = view.you.flipAvailable ? (view.players.find((p) => p.id === view.you.flipTargetId) ?? null) : null;

  // Keeps the same array between key presses so the memoized HUD is not redrawn for every letter.
  const otherPlayers = useMemo(() => view.players.filter((p) => p.id !== view.you.id), [view.players, view.you.id]);

  const message = localMessage ?? (isActive ? (error?.message ?? null) : null);

  return (
    <main className="party-game" style={{ display: 'flex', gap: 24, alignItems: 'flex-start', padding: 16 }}>
      {inRound && flipTarget && (
        <FlipRevealPicker
          precedingName={flipTarget.name}
          firstGuessTiles={flipTarget.board[0]?.tiles ?? null}
          flipAvailable={view.you.flipAvailable}
          eliminated={view.you.status === 'eliminated'}
          onFlip={(position) => dispatch({ type: 'flipReveal', position })}
        />
      )}
      {mustChoosePenalty && <PenaltyPrompt onChoose={(letter) => dispatch({ type: 'choosePenalty', letter })} />}
      <section style={{ flex: 1, textAlign: 'center', position: 'relative', minWidth: 0 }}>
        {(inRound || view.phase === 'roundEnd') && (
          <div className="party-top-left">
            {!topFree && faceUpPanel}
          </div>
        )}
        <PokerTable
          view={view}
          onRejoin={() => dispatch({ type: 'rejoin' })}
          current={isActive ? current : ''}
          message={isActive ? message : null}
          penaltyLetter={penaltyVisible ? view.penaltyLetter : null}
          topCenter={topFree && showFaceUp ? faceUpPanel : undefined}
        />
        {error && !isActive && (
          <div role="alert" style={{ color: '#900', margin: '8px 0' }}>
            {error.message}
          </div>
        )}
        {inRound && (
          <Keyboard
            onLetter={onLetter}
            onEnter={onEnter}
            onBackspace={onBackspace}
            statuses={keyStatuses}
            disabled={!isActive}
          />
        )}
        {view.phase === 'roundEnd' && <RoundResults
            view={view}
            onNextRound={() => dispatch({ type: 'nextRound' })}
            onEndGame={() => dispatch({ type: 'endGame' })}
            onChoosePenalty={(letter) => dispatch({ type: 'choosePenalty', letter })}
          />}
        {view.phase === 'ended' && <GameOver view={view} />}
        {inRound && (
          <>
            <PreMovePanel
              you={view.you}
              isActive={isActive}
              dictionary={allowed}
              onQueuePreMove={(word) => dispatch({ type: 'queuePreMove', word })}
              onCancelPreMove={() => dispatch({ type: 'cancelPreMove' })}
              onOpenConditionGrid={() => setGridOpen(true)}
              onCancelConditionalMove={(id) => dispatch({ type: 'cancelConditionalMove', id })}
            />

          </>
        )}
        {gridOpen && preceding && (
          <ConditionGrid
            precedingName={preceding.name}
            precedingBoard={preceding.board}
            dictionary={allowed}
            disabled={view.you.status === 'eliminated'}
            onConfirm={confirmMove}
            onCancel={() => setGridOpen(false)}
          />
        )}
      </section>
      {view.settings.hudEnabled && me && (
        <PartyHud
          dictionary={dictionary}
          allowed={allowed}
          board={me.board}
          others={otherPlayers}
          round={view.round}
        />
      )}
    </main>
  );
}
